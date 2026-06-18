// Billing abstraction (SPEC §3): every payment path — manual links or a
// merchant-of-record (Dodo Payments) — goes through this interface. The
// webhook route and the admin plan toggle both apply normalized BillingEvents,
// so swapping providers never touches app code.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { subscriptions, workspaces } from "@/db/schema";
import { logEvent } from "@/lib/events";
import type { Plan } from "@/lib/plan";
import { getDodoConfig } from "./config";
import { createDodoProvider } from "./dodo";
import { manualProvider } from "./manual";

export type PlanChoice = "solo" | "studio" | "founding";

export interface CheckoutContext {
  /** null for logged-out landing-page purchases (matched later by email). */
  workspaceId: string | null;
  planChoice: PlanChoice;
  email: string | null;
  successUrl: string;
  cancelUrl: string;
}

export interface BillingEvent {
  type: "subscription_updated" | "subscription_canceled";
  /** Provider-side subscription id; `manual:<workspaceId>` in manual mode. */
  externalId: string;
  workspaceId: string;
  plan: Plan | null;
  /** Set the workspace founding flag when defined (founding plan ↔ Studio). */
  founding?: boolean;
  status: string;
  currentPeriodEnd: Date | null;
  /** Provider customer id, when known (for the customer portal / admin link). */
  customerId?: string | null;
}

/**
 * A subscription whose webhook carried no workspace id (a logged-out landing
 * purchase). Recorded keyed by buyer email and reconciled on next login.
 */
export interface UnclaimedEvent {
  email: string;
  externalId: string;
  plan: Plan | null;
  founding: boolean;
  status: string;
  canceled: boolean;
  currentPeriodEnd: Date | null;
  customerId: string | null;
}

/** Verified, idempotency-ready webhook (D2.3 stores payload + dedupes by id). */
export interface NormalizedWebhook {
  eventId: string;
  rawType: string;
  payload: unknown;
  /** null = no workspace-matched plan change (audit-only, or unclaimed below). */
  billingEvent: BillingEvent | null;
  /** Set when the event matched no workspace but a buyer email (unclaimed). */
  unclaimed?: UnclaimedEvent | null;
}

export interface BillingProvider {
  name: string;
  mode: "test" | "live" | "manual";
  /** Returns a hosted checkout URL, or null when not configured. */
  createCheckoutUrl(context: CheckoutContext): Promise<string | null>;
  /** Verifies + normalizes a provider webhook. Throws on signature failure. */
  parseWebhook(request: Request): Promise<NormalizedWebhook | null>;
  /** Customer self-service portal, when the provider offers one (D2.5). */
  customerPortalUrl?(opts: { customerId: string }): Promise<string | null>;
}

export function getBillingProvider(
  env: Record<string, string | undefined> = process.env,
): BillingProvider {
  const dodo = getDodoConfig(env);
  return dodo ? createDodoProvider(dodo) : manualProvider;
}

/** Pure mapping used by applyBillingEvent; split out for tests. */
export function subscriptionValuesFromEvent(event: BillingEvent): {
  workspaceId: string;
  provider: string;
  externalId: string;
  status: string;
  currentPeriodEnd: Date | null;
  plan: Plan | null;
  customerId: string | null;
} {
  return {
    workspaceId: event.workspaceId,
    provider: event.externalId.startsWith("manual:") ? "manual" : "dodo",
    externalId: event.externalId,
    status: event.type === "subscription_canceled" ? "canceled" : event.status,
    currentPeriodEnd: event.currentPeriodEnd,
    plan: event.plan ?? null,
    customerId: event.customerId ?? null,
  };
}

/** A canceled subscription drops the workspace back to the unpaid Free plan. */
export function planAfterEvent(event: BillingEvent): Plan | null {
  if (event.type === "subscription_canceled") return "free";
  return event.plan;
}

/** Cancellation also clears the founding flag. */
export function foundingAfterEvent(event: BillingEvent): boolean | undefined {
  if (event.type === "subscription_canceled") return false;
  return event.founding;
}

/**
 * Turns a stored unclaimed subscription into a normal BillingEvent once a
 * workspace claims it (on the buyer's next login). Pure — split out for tests.
 */
export function billingEventFromUnclaimed(
  unclaimed: {
    externalId: string | null;
    plan: Plan | null;
    founding: boolean;
    status: string | null;
    currentPeriodEnd: Date | null;
    customerId: string | null;
    id: string;
  },
  workspaceId: string,
): BillingEvent {
  const canceled = unclaimed.status === "canceled";
  return {
    type: canceled ? "subscription_canceled" : "subscription_updated",
    externalId: unclaimed.externalId ?? `unclaimed:${unclaimed.id}`,
    workspaceId,
    plan: unclaimed.plan,
    founding: unclaimed.founding,
    status: unclaimed.status ?? "active",
    currentPeriodEnd: unclaimed.currentPeriodEnd,
    customerId: unclaimed.customerId,
  };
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
  const founding = foundingAfterEvent(event);
  const workspaceUpdate: { plan?: Plan; founding?: boolean } = {};
  if (plan) workspaceUpdate.plan = plan;
  if (founding !== undefined) workspaceUpdate.founding = founding;

  if (Object.keys(workspaceUpdate).length > 0) {
    await db
      .update(workspaces)
      .set(workspaceUpdate)
      .where(eq(workspaces.id, event.workspaceId));
    await logEvent("plan_changed", {
      workspaceId: event.workspaceId,
      meta: {
        plan: plan ?? null,
        founding: founding ?? null,
        status: values.status,
        provider: values.provider,
      },
    });
  }
}
