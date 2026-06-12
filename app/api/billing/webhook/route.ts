// Billing webhook stub (SPEC §3): already wired to the provider interface so
// a real merchant-of-record only needs a BillingProvider implementation.
import { NextResponse } from "next/server";
import { applyBillingEvent, getBillingProvider } from "@/lib/billing";

export async function POST(request: Request) {
  const provider = getBillingProvider();
  try {
    const event = await provider.parseWebhook(request);
    if (!event) {
      // Nothing actionable (manual mode always lands here).
      return new NextResponse(null, { status: 204 });
    }
    await applyBillingEvent(event);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("billing webhook rejected:", error);
    return NextResponse.json({ error: "invalid webhook" }, { status: 400 });
  }
}
