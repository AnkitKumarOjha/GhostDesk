// Billing webhook (D2.3): verifies the provider signature, dedupes by event
// id, applies the normalized event (idempotent upsert), then records the raw
// payload for audit. Apply runs before the audit insert so a transient apply
// failure (500) is retried by the provider rather than silently deduped.
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  paymentEvents,
  subscriptions,
  users,
  workspaces,
} from "@/db/schema";
import { applyBillingEvent, getBillingProvider } from "@/lib/billing";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { createNotification, notifyAdmins } from "@/lib/notifications";

type BillingEventLike = { workspaceId: string; founding?: boolean; type: string } | null;

async function emitNotifications(
  rawType: string,
  payload: unknown,
  billingEvent: BillingEventLike,
): Promise<void> {
  // New founding member (admin-only alert).
  if (
    billingEvent?.founding === true &&
    billingEvent.type === "subscription_updated"
  ) {
    await notifyAdmins({
      type: "founding_member_joined",
      title: "A founding member joined 🎉",
      href: "/admin",
    });
  }

  // Welcome email on first activation (Dodo sends subscription.active once at
  // creation; renewals come as subscription.renewed).
  if (rawType === "subscription.active" && billingEvent?.workspaceId) {
    const [owner] = await getDb()
      .select({ email: users.email })
      .from(workspaces)
      .innerJoin(users, eq(workspaces.ownerUserId, users.id))
      .where(eq(workspaces.id, billingEvent.workspaceId));
    if (owner?.email) {
      const appUrl = process.env.APP_URL ?? "http://localhost:3000";
      const { html, text } = renderEmail({
        heading: "Welcome to GhostDesk 🎉",
        paragraphs: [
          "Your plan is active — thank you for backing GhostDesk.",
          "Add a client, paste 10 of their posts, and send your first approval link. Your receipt arrives separately from our payment provider.",
        ],
        button: { label: "Open your dashboard", url: `${appUrl}/app` },
      });
      await sendEmail({
        to: owner.email,
        workspaceId: billingEvent.workspaceId,
        kind: "welcome",
        subject: "Welcome to GhostDesk",
        text,
        html,
      });
    }
  }

  // Failed payment → notify the affected workspace, resolved via customer id.
  if (rawType === "payment.failed") {
    const customerId = (
      payload as { data?: { customer?: { customer_id?: string } } }
    )?.data?.customer?.customer_id;
    if (customerId) {
      const sub = await getDb().query.subscriptions.findFirst({
        where: eq(subscriptions.customerId, customerId),
        columns: { workspaceId: true },
      });
      if (sub) {
        await createNotification({
          workspaceId: sub.workspaceId,
          type: "payment_failed",
          title: "A payment failed",
          body: "Update your card to keep your plan active.",
          href: "/app/settings",
        });
      }
    }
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

  // Apply first (idempotent upsert), so a failure here returns 500 and the
  // provider retries — we haven't yet written the dedupe row.
  if (normalized.billingEvent) {
    try {
      await applyBillingEvent(normalized.billingEvent);
    } catch (error) {
      console.error("billing webhook apply failed:", error);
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

  // Bell notifications (D4.2): payment failure → the affected workspace;
  // a new founding member → admins.
  await emitNotifications(normalized.rawType, normalized.payload, normalized.billingEvent);

  return NextResponse.json({ ok: true });
}
