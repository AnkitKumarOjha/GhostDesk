import { afterEach, describe, expect, it } from "vitest";
import { isAdminEmail } from "@/lib/admin";
import {
  getBillingProvider,
  planAfterEvent,
  subscriptionValuesFromEvent,
  type BillingEvent,
} from "./index";

const baseEvent: BillingEvent = {
  type: "subscription_updated",
  externalId: "manual:ws-1",
  workspaceId: "ws-1",
  plan: "studio",
  status: "active",
  currentPeriodEnd: null,
};

describe("subscriptionValuesFromEvent", () => {
  it("maps manual events to the manual provider", () => {
    expect(subscriptionValuesFromEvent(baseEvent)).toEqual({
      workspaceId: "ws-1",
      provider: "manual",
      externalId: "manual:ws-1",
      status: "active",
      currentPeriodEnd: null,
      plan: "studio",
      customerId: null,
    });
  });

  it("marks cancellations as canceled and non-manual subs as dodo", () => {
    const values = subscriptionValuesFromEvent({
      ...baseEvent,
      type: "subscription_canceled",
      externalId: "sub_123",
      status: "active",
      customerId: "cus_9",
    });
    expect(values.status).toBe("canceled");
    expect(values.provider).toBe("dodo");
    expect(values.customerId).toBe("cus_9");
  });
});

describe("planAfterEvent", () => {
  it("applies the event plan on updates and drops to solo on cancel", () => {
    expect(planAfterEvent(baseEvent)).toBe("studio");
    expect(
      planAfterEvent({ ...baseEvent, type: "subscription_canceled" }),
    ).toBe("solo");
    expect(planAfterEvent({ ...baseEvent, plan: null })).toBeNull();
  });
});

describe("manual provider", () => {
  afterEach(() => {
    delete process.env.PAYMENT_LINK_STUDIO;
    delete process.env.PAYMENT_LINK_SOLO;
  });

  it("returns the env payment link for the requested plan, or null", async () => {
    const provider = getBillingProvider({});
    expect(provider.name).toBe("manual");
    const ctx = {
      workspaceId: "w",
      planChoice: "studio" as const,
      email: null,
      successUrl: "https://app/s",
      cancelUrl: "https://app/c",
    };
    expect(await provider.createCheckoutUrl(ctx)).toBeNull();

    process.env.PAYMENT_LINK_STUDIO = "https://pay.example/studio";
    expect(await provider.createCheckoutUrl(ctx)).toBe(
      "https://pay.example/studio",
    );
  });

  it("ignores webhooks in manual mode", async () => {
    const provider = getBillingProvider({});
    expect(
      await provider.parseWebhook(new Request("http://x", { method: "POST" })),
    ).toBeNull();
  });
});

describe("isAdminEmail", () => {
  it("matches against the comma-separated allowlist, case-insensitively", () => {
    const env = { ADMIN_EMAILS: "Boss@Example.com, second@example.com" };
    expect(isAdminEmail("boss@example.com", env)).toBe(true);
    expect(isAdminEmail(" SECOND@EXAMPLE.COM ", env)).toBe(true);
    expect(isAdminEmail("intruder@example.com", env)).toBe(false);
    expect(isAdminEmail(null, env)).toBe(false);
    expect(isAdminEmail("boss@example.com", {})).toBe(false);
  });
});
