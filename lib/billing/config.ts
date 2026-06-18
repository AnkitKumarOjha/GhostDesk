// Dodo Payments configuration (D2.1). All identifiers come from env; nothing
// hardcoded. Test mode until Human Gate D. See the official SDK:
// `dodopayments` (client.checkoutSessions.create, webhook-events types).
import type { Plan } from "@/lib/plan";

export type DodoMode = "test" | "live";

export interface DodoConfig {
  apiKey: string;
  webhookSecret: string;
  mode: DodoMode;
  /** Dodo environment string for the SDK client. */
  environment: "test_mode" | "live_mode";
  products: {
    solo: string;
    studio: string;
    founding: string;
  };
  /** Hosted static payment links per plan (optional; checkout falls back to
   * manual mode when a link is missing). */
  links: {
    solo?: string;
    studio?: string;
    founding?: string;
  };
}

/** Returns config only when fully set up; otherwise null (manual mode). */
export function getDodoConfig(
  env: Record<string, string | undefined> = process.env,
): DodoConfig | null {
  const apiKey = env.DODO_API_KEY;
  const webhookSecret = env.DODO_WEBHOOK_SECRET;
  const solo = env.DODO_PRODUCT_SOLO;
  const studio = env.DODO_PRODUCT_STUDIO;
  const founding = env.DODO_PRODUCT_FOUNDING;
  if (!apiKey || !webhookSecret || !solo || !studio || !founding) {
    return null;
  }
  const mode: DodoMode = env.DODO_MODE === "live" ? "live" : "test";
  return {
    apiKey,
    webhookSecret,
    mode,
    environment: mode === "live" ? "live_mode" : "test_mode",
    products: { solo, studio, founding },
    links: {
      solo: env.DODO_LINK_SOLO,
      studio: env.DODO_LINK_STUDIO,
      founding: env.DODO_LINK_FOUNDING,
    },
  };
}

/** The hosted static payment link for a plan choice, when configured. */
export function linkForPlanChoice(
  choice: "solo" | "studio" | "founding",
  config: DodoConfig,
): string | undefined {
  return config.links[choice];
}

export interface ResolvedPlan {
  plan: Plan;
  founding: boolean;
}

/** Maps a Dodo product id to our plan + founding flag. */
export function planForProduct(
  productId: string,
  config: DodoConfig,
): ResolvedPlan | null {
  if (productId === config.products.solo) return { plan: "solo", founding: false };
  if (productId === config.products.studio) {
    return { plan: "studio", founding: false };
  }
  if (productId === config.products.founding) {
    return { plan: "studio", founding: true };
  }
  return null;
}
