// Billing webhook (D2.3): verifies the provider signature, dedupes by event
// id, applies the normalized event (idempotent upsert), then records the raw
// payload for audit. Apply runs before the audit insert so a transient apply
// failure (500) is retried by the provider rather than silently deduped.
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { paymentEvents } from "@/db/schema";
import { applyBillingEvent, getBillingProvider } from "@/lib/billing";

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

  return NextResponse.json({ ok: true });
}
