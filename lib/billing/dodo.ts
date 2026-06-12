// Dodo Payments provider (D2.1). The only file that imports the Dodo SDK.
// Shapes come from the official `dodopayments` types and the Standard Webhooks
// spec — nothing invented. Test mode until Human Gate D.
import DodoPayments from "dodopayments";
import { Webhook } from "standardwebhooks";
import {
  planForProduct,
  productForPlanChoice,
  type DodoConfig,
} from "./config";
import type { BillingEvent, BillingProvider, NormalizedWebhook } from "./index";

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
  customer?: { customer_id?: string };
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

export function createDodoProvider(config: DodoConfig): BillingProvider {
  return {
    name: "dodo",
    mode: config.mode,

    async createCheckoutUrl(ctx) {
      const client = new DodoPayments({
        bearerToken: config.apiKey,
        environment: config.environment,
      });
      const session = await client.checkoutSessions.create({
        product_cart: [
          { product_id: productForPlanChoice(ctx.planChoice, config), quantity: 1 },
        ],
        return_url: ctx.successUrl,
        cancel_url: ctx.cancelUrl,
        metadata: {
          workspace_id: ctx.workspaceId,
          plan_choice: ctx.planChoice,
        },
      });
      return session.checkout_url ?? null;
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

      const result: NormalizedWebhook = {
        eventId: headers["webhook-id"],
        rawType: verified.type ?? "unknown",
        payload: verified,
        billingEvent: dodoEventToBillingEvent(verified, config),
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
