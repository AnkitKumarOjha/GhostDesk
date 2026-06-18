import { describe, expect, it } from "vitest";
import { billingEventFromUnclaimed, type UnclaimedEvent } from "./index";
import { getDodoConfig, planForProduct } from "./config";
import { dodoEventToBillingEvent, dodoEventToUnclaimed } from "./dodo";

const env = {
  DODO_API_KEY: "dodo_test_key",
  DODO_WEBHOOK_SECRET: "whsec_test",
  DODO_PRODUCT_SOLO: "pdt_solo",
  DODO_PRODUCT_STUDIO: "pdt_studio",
  DODO_PRODUCT_FOUNDING: "pdt_founding",
  DODO_MODE: "test",
};
const config = getDodoConfig(env)!;

// Recorded-shape fixtures matching dodopayments WebhookPayload (type +
// data{payload_type:"Subscription", ...}).
function subscriptionEvent(
  type: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    type,
    timestamp: "2026-06-12T10:00:00Z",
    data: {
      payload_type: "Subscription",
      subscription_id: "sub_abc123",
      status: "active",
      product_id: "pdt_studio",
      metadata: { workspace_id: "ws-42", plan_choice: "studio" },
      next_billing_date: "2026-07-12T10:00:00Z",
      customer: { customer_id: "cus_77" },
      recurring_pre_tax_amount: 11900,
      currency: "USD",
      ...overrides,
    },
  };
}

describe("getDodoConfig", () => {
  it("returns null until all required env vars are present", () => {
    expect(getDodoConfig({})).toBeNull();
    expect(getDodoConfig({ ...env, DODO_PRODUCT_FOUNDING: undefined })).toBeNull();
  });

  it("defaults to test mode and maps environment", () => {
    expect(config.mode).toBe("test");
    expect(config.environment).toBe("test_mode");
    expect(getDodoConfig({ ...env, DODO_MODE: "live" })?.environment).toBe(
      "live_mode",
    );
  });
});

describe("planForProduct", () => {
  it("maps product ids to plan + founding", () => {
    expect(planForProduct("pdt_solo", config)).toEqual({ plan: "solo", founding: false });
    expect(planForProduct("pdt_studio", config)).toEqual({ plan: "studio", founding: false });
    expect(planForProduct("pdt_founding", config)).toEqual({ plan: "studio", founding: true });
    expect(planForProduct("pdt_unknown", config)).toBeNull();
  });
});

describe("dodoEventToBillingEvent", () => {
  it("maps subscription.active to a plan grant", () => {
    const event = dodoEventToBillingEvent(subscriptionEvent("subscription.active"), config);
    expect(event).toMatchObject({
      type: "subscription_updated",
      externalId: "sub_abc123",
      workspaceId: "ws-42",
      plan: "studio",
      founding: false,
      customerId: "cus_77",
    });
    expect(event?.currentPeriodEnd?.toISOString()).toBe("2026-07-12T10:00:00.000Z");
  });

  it("maps the founding product to founding=true", () => {
    const event = dodoEventToBillingEvent(
      subscriptionEvent("subscription.renewed", { product_id: "pdt_founding" }),
      config,
    );
    expect(event?.plan).toBe("studio");
    expect(event?.founding).toBe(true);
  });

  it("maps cancelled / expired / failed to a cancellation", () => {
    for (const type of [
      "subscription.cancelled",
      "subscription.expired",
      "subscription.failed",
    ]) {
      const event = dodoEventToBillingEvent(subscriptionEvent(type), config);
      expect(event?.type, type).toBe("subscription_canceled");
    }
  });

  it("ignores payment.* events (recorded for audit, no plan change)", () => {
    const payment = {
      type: "payment.succeeded",
      data: { payload_type: "Payment", payment_id: "pay_1" },
    };
    expect(dodoEventToBillingEvent(payment, config)).toBeNull();
  });

  it("ignores subscription events missing the workspace id", () => {
    const event = subscriptionEvent("subscription.active", { metadata: {} });
    expect(dodoEventToBillingEvent(event, config)).toBeNull();
  });
});

describe("activation by plan (workspace-matched fixtures)", () => {
  it("solo activate → plan solo", () => {
    const event = dodoEventToBillingEvent(
      subscriptionEvent("subscription.active", { product_id: "pdt_solo" }),
      config,
    );
    expect(event).toMatchObject({
      type: "subscription_updated",
      plan: "solo",
      founding: false,
    });
  });

  it("studio activate → plan studio", () => {
    const event = dodoEventToBillingEvent(
      subscriptionEvent("subscription.active", { product_id: "pdt_studio" }),
      config,
    );
    expect(event).toMatchObject({ plan: "studio", founding: false });
  });

  it("founding activate → studio + founding flag", () => {
    const event = dodoEventToBillingEvent(
      subscriptionEvent("subscription.active", { product_id: "pdt_founding" }),
      config,
    );
    expect(event).toMatchObject({ plan: "studio", founding: true });
  });
});

describe("unclaimed (logged-out) purchases", () => {
  // A landing-page purchase: no workspace_id in metadata, buyer identified by
  // the payment's customer email.
  function loggedOutEvent(type: string, overrides: Record<string, unknown> = {}) {
    return {
      type,
      timestamp: "2026-06-12T10:00:00Z",
      data: {
        payload_type: "Subscription",
        subscription_id: "sub_anon1",
        status: "active",
        product_id: "pdt_founding",
        metadata: {},
        next_billing_date: "2027-06-12T10:00:00Z",
        customer: { customer_id: "cus_anon", email: "buyer@acme.com" },
        ...overrides,
      },
    };
  }

  // Mirrors how upsertUnclaimedSubscription normalizes a cancellation's status.
  function storedRow(u: UnclaimedEvent, id: string) {
    return {
      externalId: u.externalId,
      plan: u.plan,
      founding: u.founding,
      status: u.canceled ? "canceled" : u.status,
      currentPeriodEnd: u.currentPeriodEnd,
      customerId: u.customerId,
      id,
    };
  }

  it("maps a no-workspace founding purchase to an unclaimed event keyed by buyer email", () => {
    const u = dodoEventToUnclaimed(loggedOutEvent("subscription.active"), config);
    expect(u).toMatchObject({
      email: "buyer@acme.com",
      externalId: "sub_anon1",
      plan: "studio",
      founding: true,
      canceled: false,
      customerId: "cus_anon",
    });
  });

  it("falls back to metadata.user_email when the customer carries no email", () => {
    const u = dodoEventToUnclaimed(
      loggedOutEvent("subscription.active", {
        customer: { customer_id: "c" },
        metadata: { user_email: "fallback@acme.com" },
      }),
      config,
    );
    expect(u?.email).toBe("fallback@acme.com");
  });

  it("is null when a workspace id IS present (that's the claimed path)", () => {
    expect(
      dodoEventToUnclaimed(
        loggedOutEvent("subscription.active", {
          metadata: { workspace_id: "ws-1" },
        }),
        config,
      ),
    ).toBeNull();
  });

  it("is null without any buyer email (can't reconcile)", () => {
    expect(
      dodoEventToUnclaimed(
        loggedOutEvent("subscription.active", {
          customer: { customer_id: "c" },
          metadata: {},
        }),
        config,
      ),
    ).toBeNull();
  });

  it("ignores payment.* events (recorded for audit only)", () => {
    expect(
      dodoEventToUnclaimed(
        { type: "payment.failed", data: { payload_type: "Payment" } },
        config,
      ),
    ).toBeNull();
  });

  it("claims into a workspace on next login, carrying the founding flag", () => {
    const u = dodoEventToUnclaimed(loggedOutEvent("subscription.active"), config)!;
    const claimed = billingEventFromUnclaimed(storedRow(u, "row-1"), "ws-99");
    expect(claimed).toMatchObject({
      type: "subscription_updated",
      workspaceId: "ws-99",
      externalId: "sub_anon1",
      plan: "studio",
      founding: true,
    });
  });

  it("claims a cancelled unclaimed sub as a cancellation (drops to solo)", () => {
    const u = dodoEventToUnclaimed(
      loggedOutEvent("subscription.cancelled", { status: "cancelled" }),
      config,
    )!;
    expect(u.canceled).toBe(true);
    const claimed = billingEventFromUnclaimed(storedRow(u, "row-2"), "ws-99");
    expect(claimed.type).toBe("subscription_canceled");
  });
});
