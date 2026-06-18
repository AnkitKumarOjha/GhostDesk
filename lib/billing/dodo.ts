// Dodo Payments provider (D2.1). The only file that imports the Dodo SDK.
// Shapes come from the official `dodopayments` types and the Standard Webhooks
// spec — nothing invented. Test mode until Human Gate D.
import DodoPayments from "dodopayments";
import { Webhook } from "standardwebhooks";
import { buildCheckoutUrl } from "./checkout-link";
import { linkForPlanChoice, planForProduct, type DodoConfig } from "./config";
import type {
  BillingEvent,
  BillingProvider,
  NormalizedWebhook,
  UnclaimedEvent,
} from "./index";

// Minimal view of the verified webhook payload (see dodopayments
// webhook-events: WebhookPayload { type, timestamp, data }).
interface DodoWebhookData {
  payload_type?: string;
  subscription_id?: string;
  status?: string;
  product_id?: string;
  metadata?: Record<string, string>;
  next_billing_date?: string | null;
  cancelled_at?: string | null;
  customer?: { customer_id?: string; email?: string };
}
interface DodoWebhook {
  type?: string;
  timestamp?: string;
  data?: DodoWebhookData;
}

const CANCEL_TYPES = new Set([
  "subscription.cancelled",
  "subscription.expired",
  "subscription.failed",
]);

/** Pure mapper (unit-tested with fixtures in D2.3). */
export function dodoEventToBillingEvent(
  evt: DodoWebhook,
  config: DodoConfig,
): BillingEvent | null {
  const type = evt.type ?? "";
  // Only subscription lifecycle events drive plan state; payment.* events are
  // recorded for audit but don't change access here.
  if (!type.startsWith("subscription.")) return null;

  const data = evt.data;
  if (!data || data.payload_type !== "Subscription") return null;

  const workspaceId = data.metadata?.workspace_id;
  const subscriptionId = data.subscription_id;
  if (!workspaceId || !subscriptionId) return null;

  const resolved = data.product_id
    ? planForProduct(data.product_id, config)
    : null;
  const canceled = CANCEL_TYPES.has(type);
  const period = data.next_billing_date ? new Date(data.next_billing_date) : null;

  return {
    type: canceled ? "subscription_canceled" : "subscription_updated",
    externalId: subscriptionId,
    workspaceId,
    plan: resolved?.plan ?? null,
    founding: resolved?.founding,
    status: data.status ?? (canceled ? "canceled" : "active"),
    currentPeriodEnd:
      period && !Number.isNaN(period.getTime()) ? period : null,
    customerId: data.customer?.customer_id ?? null,
  };
}

/**
 * Same lifecycle event, but with no workspace id in the metadata (a logged-out
 * landing purchase). Resolved to a buyer email so the webhook can store it as
 * unclaimed and reconcile on next login. Pure — unit-tested with fixtures.
 */
export function dodoEventToUnclaimed(
  evt: DodoWebhook,
  config: DodoConfig,
): UnclaimedEvent | null {
  const type = evt.type ?? "";
  if (!type.startsWith("subscription.")) return null;

  const data = evt.data;
  if (!data || data.payload_type !== "Subscription") return null;

  // This is the *unclaimed* path only — a matched workspace goes through
  // dodoEventToBillingEvent instead.
  if (data.metadata?.workspace_id) return null;

  const email = data.customer?.email ?? data.metadata?.user_email;
  const subscriptionId = data.subscription_id;
  if (!email || !subscriptionId) return null;

  const resolved = data.product_id
    ? planForProduct(data.product_id, config)
    : null;
  const canceled = CANCEL_TYPES.has(type);
  const period = data.next_billing_date ? new Date(data.next_billing_date) : null;

  return {
    email,
    externalId: subscriptionId,
    plan: resolved?.plan ?? null,
    founding: resolved?.founding ?? false,
    status: data.status ?? (canceled ? "canceled" : "active"),
    canceled,
    currentPeriodEnd:
      period && !Number.isNaN(period.getTime()) ? period : null,
    customerId: data.customer?.customer_id ?? null,
  };
}

export function createDodoProvider(config: DodoConfig): BillingProvider {
  return {
    name: "dodo",
    mode: config.mode,

    async createCheckoutUrl(ctx) {
      // Hosted static payment links: no API round-trip, just our env link with
      // the return URL + buyer metadata appended. Logged-out buyers have no
      // workspace id; the webhook matches those by email instead.
      const link = linkForPlanChoice(ctx.planChoice, config);
      if (!link) return null;
      return buildCheckoutUrl({
        link,
        redirectUrl: ctx.successUrl,
        workspaceId: ctx.workspaceId,
        email: ctx.email,
      });
    },

    async parseWebhook(request) {
      const raw = await request.text();
      const headers = {
        "webhook-id": request.headers.get("webhook-id") ?? "",
        "webhook-signature": request.headers.get("webhook-signature") ?? "",
        "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
      };
      // Throws WebhookVerificationError on a bad signature.
      const verified = new Webhook(config.webhookSecret).verify(
        raw,
        headers,
      ) as DodoWebhook;

      const billingEvent = dodoEventToBillingEvent(verified, config);
      const result: NormalizedWebhook = {
        eventId: headers["webhook-id"],
        rawType: verified.type ?? "unknown",
        payload: verified,
        billingEvent,
        // A matched workspace takes priority; only fall back to the unclaimed
        // (email-keyed) path when no workspace id was present.
        unclaimed: billingEvent ? null : dodoEventToUnclaimed(verified, config),
      };
      return result;
    },

    async customerPortalUrl({ customerId }) {
      const client = new DodoPayments({
        bearerToken: config.apiKey,
        environment: config.environment,
      });
      const session = await client.customers.customerPortal.create(customerId);
      return session.link ?? null;
    },
  };
}
