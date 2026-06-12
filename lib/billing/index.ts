// Billing abstraction (SPEC §3): every payment path — manual links today, a
// merchant-of-record provider later — goes through this interface. The
// webhook route and the admin plan toggle both apply normalized
// BillingEvents, so swapping providers never touches app code.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { subscriptions, workspaces } from "@/db/schema";
import { logEvent } from "@/lib/events";
import type { Plan } from "@/lib/plan";
import { manualProvider } from "./manual";

export interface CheckoutContext {
  workspaceId: string;
  plan: Plan;
  email: string | null;
}

export interface BillingEvent {
  type: "subscription_updated" | "subscription_canceled";
  /** Provider-side subscription id; `manual:<workspaceId>` in manual mode. */
  externalId: string;
  workspaceId: string;
  plan: Plan | null;
  status: string;
  currentPeriodEnd: Date | null;
}

export interface BillingProvider {
  name: string;
  /** Where the user goes to pay; null when not configured. */
  checkoutUrl(context: CheckoutContext): string | null;
  /**
   * Verifies and normalizes a provider webhook. Returns null for requests
   * that should be ignored. Throws on verification failure.
   */
  parseWebhook(request: Request): Promise<BillingEvent | null>;
}

export function getBillingProvider(
  env: Record<string, string | undefined> = process.env,
): BillingProvider {
  // v1 ships manual-only; future providers branch on env.BILLING_PROVIDER.
  void env.BILLING_PROVIDER;
  return manualProvider;
}

/** Pure mapping used by applyBillingEvent; split out for tests. */
export function subscriptionValuesFromEvent(event: BillingEvent): {
  workspaceId: string;
  provider: string;
  externalId: string;
  status: string;
  currentPeriodEnd: Date | null;
} {
  return {
    workspaceId: event.workspaceId,
    provider: event.externalId.startsWith("manual:") ? "manual" : "webhook",
    externalId: event.externalId,
    status: event.type === "subscription_canceled" ? "canceled" : event.status,
    currentPeriodEnd: event.currentPeriodEnd,
  };
}

/** A canceled subscription drops the workspace back to Solo. */
export function planAfterEvent(event: BillingEvent): Plan | null {
  if (event.type === "subscription_canceled") return "solo";
  return event.plan;
}

export async function applyBillingEvent(event: BillingEvent): Promise<void> {
  const db = getDb();
  const values = subscriptionValuesFromEvent(event);

  const existing = await db.query.subscriptions.findFirst({
    where: and(
      eq(subscriptions.workspaceId, event.workspaceId),
      eq(subscriptions.externalId, event.externalId),
    ),
  });
  if (existing) {
    await db
      .update(subscriptions)
      .set(values)
      .where(eq(subscriptions.id, existing.id));
  } else {
    await db.insert(subscriptions).values(values);
  }

  const plan = planAfterEvent(event);
  if (plan) {
    await db
      .update(workspaces)
      .set({ plan })
      .where(eq(workspaces.id, event.workspaceId));
    await logEvent("plan_changed", {
      workspaceId: event.workspaceId,
      meta: { plan, status: values.status, provider: values.provider },
    });
  }
}
