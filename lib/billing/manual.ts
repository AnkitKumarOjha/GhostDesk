// v1 manual billing (SPEC §3): static payment links from env + the admin
// plan toggle. No webhooks — the admin flips plans by hand after payment.
// Kept as the fallback when Dodo isn't configured (D2.5).
import type { BillingProvider } from "./index";

export const manualProvider: BillingProvider = {
  name: "manual",
  mode: "manual",
  async createCheckoutUrl(context) {
    const link =
      context.planChoice === "solo"
        ? process.env.PAYMENT_LINK_SOLO
        : process.env.PAYMENT_LINK_STUDIO;
    return link || null;
  },
  // Manual mode has no webhooks; the route 204s anything that arrives.
  async parseWebhook() {
    return null;
  },
};
