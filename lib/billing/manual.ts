// v1 manual billing (SPEC §3): static payment links from env + the admin
// plan toggle. No webhooks — the admin flips plans by hand after payment.
import type { BillingProvider } from "./index";

export const manualProvider: BillingProvider = {
  name: "manual",
  checkoutUrl(context) {
    const link =
      context.plan === "studio"
        ? process.env.PAYMENT_LINK_STUDIO
        : process.env.PAYMENT_LINK_SOLO;
    return link || null;
  },
  // Manual mode has no webhooks; the route 204s anything that arrives.
  async parseWebhook() {
    return null;
  },
};
