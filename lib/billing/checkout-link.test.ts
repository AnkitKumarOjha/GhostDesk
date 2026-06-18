import { describe, expect, it } from "vitest";
import { buildCheckoutUrl } from "./checkout-link";
import { getDodoConfig, linkForPlanChoice } from "./config";

const LINK = "https://checkout.dodopayments.com/buy/pdt_abc?quantity=1";
const REDIRECT = "https://app.example.com/checkout/success?plan=studio";

describe("buildCheckoutUrl", () => {
  it("appends redirect_url + workspace/email metadata + email prefill for logged-in buyers", () => {
    const out = new URL(
      buildCheckoutUrl({
        link: LINK,
        redirectUrl: REDIRECT,
        workspaceId: "ws-42",
        email: "buyer@example.com",
      }),
    );
    expect(out.searchParams.get("redirect_url")).toBe(REDIRECT);
    expect(out.searchParams.get("metadata_workspace_id")).toBe("ws-42");
    expect(out.searchParams.get("metadata_user_email")).toBe("buyer@example.com");
    expect(out.searchParams.get("email")).toBe("buyer@example.com");
    // The base link's own params survive.
    expect(out.searchParams.get("quantity")).toBe("1");
    expect(`${out.origin}${out.pathname}`).toBe(
      "https://checkout.dodopayments.com/buy/pdt_abc",
    );
  });

  it("omits workspace id and email for logged-out landing purchases", () => {
    const out = new URL(buildCheckoutUrl({ link: LINK, redirectUrl: REDIRECT }));
    expect(out.searchParams.get("redirect_url")).toBe(REDIRECT);
    expect(out.searchParams.has("metadata_workspace_id")).toBe(false);
    expect(out.searchParams.has("metadata_user_email")).toBe(false);
    expect(out.searchParams.has("email")).toBe(false);
  });

  it("treats null workspace/email the same as absent", () => {
    const out = new URL(
      buildCheckoutUrl({
        link: LINK,
        redirectUrl: REDIRECT,
        workspaceId: null,
        email: null,
      }),
    );
    expect(out.searchParams.has("metadata_workspace_id")).toBe(false);
    expect(out.searchParams.has("email")).toBe(false);
  });
});

describe("linkForPlanChoice", () => {
  it("resolves the per-plan static link from env", () => {
    const config = getDodoConfig({
      DODO_API_KEY: "k",
      DODO_WEBHOOK_SECRET: "whsec",
      DODO_PRODUCT_SOLO: "pdt_solo",
      DODO_PRODUCT_STUDIO: "pdt_studio",
      DODO_PRODUCT_FOUNDING: "pdt_founding",
      DODO_LINK_SOLO: "https://pay/solo",
      DODO_LINK_STUDIO: "https://pay/studio",
      DODO_LINK_FOUNDING: "https://pay/founding",
    })!;
    expect(linkForPlanChoice("solo", config)).toBe("https://pay/solo");
    expect(linkForPlanChoice("studio", config)).toBe("https://pay/studio");
    expect(linkForPlanChoice("founding", config)).toBe("https://pay/founding");
  });

  it("returns undefined when a link isn't configured (manual fallback)", () => {
    const config = getDodoConfig({
      DODO_API_KEY: "k",
      DODO_WEBHOOK_SECRET: "whsec",
      DODO_PRODUCT_SOLO: "pdt_solo",
      DODO_PRODUCT_STUDIO: "pdt_studio",
      DODO_PRODUCT_FOUNDING: "pdt_founding",
    })!;
    expect(linkForPlanChoice("studio", config)).toBeUndefined();
  });
});
