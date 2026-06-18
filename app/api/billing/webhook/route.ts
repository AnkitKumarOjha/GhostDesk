// Billing webhook (D2.3) — the source of truth for plan changes. Verifies the
// provider signature, dedupes by event id, applies the normalized event
// (idempotent), then records the raw payload for audit. Apply runs before the
// audit insert so a transient apply failure (500) is retried by the provider
// rather than silently deduped.
//
// Two apply paths: a workspace-matched event flips that workspace's plan; an
// unmatched event (logged-out landing purchase) is parked in
// unclaimed_subscriptions, keyed by buyer email, and reconciled on next login.
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  paymentEvents,
  subscriptions,
  users,
  workspaces,
} from "@/db/schema";
import {
  applyBillingEvent,
  getBillingProvider,
  type NormalizedWebhook,
} from "@/lib/billing";
import { upsertUnclaimedSubscription } from "@/lib/billing/reconcile";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { createNotification, notifyAdmins } from "@/lib/notifications";

async function ownerEmail(workspaceId: string): Promise<string | null> {
  const [owner] = await getDb()
    .select({ email: users.email })
    .from(workspaces)
    .innerJoin(users, eq(workspaces.ownerUserId, users.id))
    .where(eq(workspaces.id, workspaceId));
  return owner?.email ?? null;
}

async function sendWelcomeEmail(
  email: string,
  workspaceId: string | null,
): Promise<void> {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const { html, text } = renderEmail({
    heading: "Welcome to GhostDesk 🎉",
    paragraphs: [
      "Your plan is active — thank you for backing GhostDesk.",
      "Sign in with this email any time to open your dashboard, add a client, paste ~10 of their posts, and send your first approval link. Your receipt arrives separately from our payment provider.",
    ],
    button: { label: "Open your dashboard", url: `${appUrl}/app` },
  });
  await sendEmail({
    to: email,
    workspaceId,
    kind: "welcome",
    subject: "Welcome to GhostDesk",
    text,
    html,
  });
}

async function emitNotifications(normalized: NormalizedWebhook): Promise<void> {
  const { rawType, payload, billingEvent, unclaimed } = normalized;
  const founding =
    billingEvent?.founding === true || unclaimed?.founding === true;

  // Activation (Dodo sends subscription.active once at creation; renewals come
  // as subscription.renewed). Fire analytics + the welcome email — works for
  // both workspace-matched and unclaimed (logged-out) buyers.
  if (rawType === "subscription.active") {
    const workspaceId = billingEvent?.workspaceId ?? null;
    const plan = billingEvent?.plan ?? unclaimed?.plan ?? null;
    await logEvent("subscription_activated", {
      workspaceId,
      meta: { plan, founding },
    });

    if (founding) {
      await notifyAdmins({
        type: "founding_member_joined",
        title: "A founding member joined 🎉",
        href: "/admin",
      });
    }

    const recipient = workspaceId
      ? await ownerEmail(workspaceId)
      : (unclaimed?.email ?? null);
    if (recipient) await sendWelcomeEmail(recipient, workspaceId);
  }

  // Failed payment → analytics + notify the affected workspace, resolved via
  // the Dodo customer id stored on the subscription.
  if (rawType === "payment.failed") {
    const customerId =
      (payload as { data?: { customer?: { customer_id?: string } } })?.data
        ?.customer?.customer_id ?? null;
    let workspaceId: string | null = null;
    if (customerId) {
      const sub = await getDb().query.subscriptions.findFirst({
        where: eq(subscriptions.customerId, customerId),
        columns: { workspaceId: true },
      });
      workspaceId = sub?.workspaceId ?? null;
      if (workspaceId) {
        await createNotification({
          workspaceId,
          type: "payment_failed",
          title: "A payment failed",
          body: "Update your card to keep your plan active.",
          href: "/app/settings",
        });
      }
    }
    await logEvent("payment_failed", { workspaceId, meta: { customerId } });
  }
}

export async function POST(request: Request) {
  const provider = getBillingProvider();

  let normalized;
  try {
    // Throws on signature-verification failure.
    normalized = await provider.parseWebhook(request);
  } catch (error) {
    console.error("billing webhook rejected (bad signature):", error);
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  if (!normalized) {
    // Manual mode, or an event the provider chose to ignore.
    return new NextResponse(null, { status: 204 });
  }

  const db = getDb();

  // Idempotency: if we've already recorded this event id, it's a re-delivery.
  const seen = await db.query.paymentEvents.findFirst({
    where: eq(paymentEvents.eventId, normalized.eventId),
    columns: { id: true },
  });
  if (seen) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  // Apply first (idempotent), so a failure here returns 500 and the provider
  // retries — we haven't yet written the dedupe row. A matched workspace flips
  // its plan; an unmatched purchase is parked as unclaimed (claimed on login).
  if (normalized.billingEvent) {
    try {
      await applyBillingEvent(normalized.billingEvent);
    } catch (error) {
      console.error("billing webhook apply failed:", error);
      return NextResponse.json({ error: "apply failed" }, { status: 500 });
    }
  } else if (normalized.unclaimed) {
    try {
      await upsertUnclaimedSubscription(
        normalized.unclaimed,
        normalized.payload,
      );
    } catch (error) {
      console.error("unclaimed subscription upsert failed:", error);
      return NextResponse.json({ error: "apply failed" }, { status: 500 });
    }
  }

  // Record raw payload for audit; onConflict covers a concurrent re-delivery.
  await db
    .insert(paymentEvents)
    .values({
      eventId: normalized.eventId,
      provider: provider.name,
      type: normalized.rawType,
      workspaceId: normalized.billingEvent?.workspaceId ?? null,
      payload: normalized.payload as object,
    })
    .onConflictDoNothing({ target: paymentEvents.eventId });

  // Welcome email + analytics + bell notifications (founding member → admins,
  // failed payment → the affected workspace). The landing's founding counter
  // reads the founding flag through a 60s cache, so a founding activation
  // reflects there within the window (matched by the landing's 60s ISR).
  await emitNotifications(normalized);

  return NextResponse.json({ ok: true });
}
