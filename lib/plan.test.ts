import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canCreateClient,
  hasStudioFeatures,
  PLAN_CONFIG,
  workspaceBranding,
} from "./plan";

const SOLO_CLIENT_LIMIT = PLAN_CONFIG.solo.clientLimit;

describe("plan config (single source of truth)", () => {
  it("Free: 1 client, no white-label, no auto-nudges", () => {
    expect(PLAN_CONFIG.free).toEqual({
      label: "Free",
      clientLimit: 1,
      whiteLabel: false,
      autoNudges: false,
    });
  });
});

describe("canCreateClient — Free", () => {
  it("allows the first client", () => {
    expect(
      canCreateClient({ plan: "free", founding: false, currentClientCount: 0 })
        .allowed,
    ).toBe(true);
  });

  it("blocks the second client with an upgrade prompt", () => {
    const result = canCreateClient({
      plan: "free",
      founding: false,
      currentClientCount: 1,
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/Free plan/);
    expect(result.reason).toMatch(/Upgrade/);
  });
});

describe("canCreateClient", () => {
  it("allows solo below the limit", () => {
    expect(
      canCreateClient({ plan: "solo", founding: false, currentClientCount: 0 })
        .allowed,
    ).toBe(true);
    expect(
      canCreateClient({
        plan: "solo",
        founding: false,
        currentClientCount: SOLO_CLIENT_LIMIT - 1,
      }).allowed,
    ).toBe(true);
  });

  it("blocks solo at client #6", () => {
    const result = canCreateClient({
      plan: "solo",
      founding: false,
      currentClientCount: SOLO_CLIENT_LIMIT,
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/Solo plan/);
  });

  it("blocks solo above the limit too", () => {
    expect(
      canCreateClient({
        plan: "solo",
        founding: false,
        currentClientCount: SOLO_CLIENT_LIMIT + 3,
      }).allowed,
    ).toBe(false);
  });

  it("allows studio at any count", () => {
    expect(
      canCreateClient({
        plan: "studio",
        founding: false,
        currentClientCount: 100,
      }).allowed,
    ).toBe(true);
  });

  it("treats founding accounts as studio", () => {
    expect(
      canCreateClient({
        plan: "solo",
        founding: true,
        currentClientCount: SOLO_CLIENT_LIMIT,
      }).allowed,
    ).toBe(true);
  });
});

describe("hasStudioFeatures", () => {
  it("is true for studio plan", () => {
    expect(hasStudioFeatures("studio", false)).toBe(true);
  });
  it("is true for founding flag", () => {
    expect(hasStudioFeatures("solo", true)).toBe(true);
  });
  it("is false for plain solo", () => {
    expect(hasStudioFeatures("solo", false)).toBe(false);
  });
});

describe("workspaceBranding (white-label gating, SPEC §3)", () => {
  const stored = { logoUrl: "https://x/logo.png", accentColor: "#112233" };

  it("IGNORES stored branding fields for Free and Solo, even when set", () => {
    expect(
      workspaceBranding({ plan: "free", founding: false, ...stored }),
    ).toBeNull();
    expect(
      workspaceBranding({ plan: "solo", founding: false, ...stored }),
    ).toBeNull();
  });

  it("returns branding for Studio and for Founding accounts", () => {
    expect(
      workspaceBranding({ plan: "studio", founding: false, ...stored }),
    ).toEqual(stored);
    expect(
      workspaceBranding({ plan: "solo", founding: true, ...stored }),
    ).toEqual(stored);
  });
});

describe("white-label gating wiring (end-to-end guarantee)", () => {
  const read = (...path: string[]) =>
    readFileSync(join(__dirname, "..", ...path), "utf8");

  it.each([
    ["approval page", ["app", "approve", "[token]", "page.tsx"]],
    ["shared report page", ["app", "report", "[token]", "page.tsx"]],
    [
      "report compiler page",
      ["app", "app", "clients", "[id]", "reports", "page.tsx"],
    ],
  ] as const)(
    "%s renders branding only through workspaceBranding()",
    (_label, path) => {
      const source = read(...path);
      expect(source).toContain("workspaceBranding(");
      // No direct reads of the raw fields outside the gate.
      expect(source).not.toMatch(/workspace\.logoUrl/);
      expect(source).not.toMatch(/workspace\.accentColor/);
    },
  );

  it("the branding editor is server-side gated, not just hidden", () => {
    const source = read("app", "app", "settings", "actions.ts");
    expect(source).toContain(
      "hasStudioFeatures(workspace.plan, workspace.founding)",
    );
    expect(source).toContain("studio-only");
  });

  it("client creation is gated server-side via canCreateClient", () => {
    const source = read("app", "app", "clients", "actions.ts");
    expect(source).toContain("canCreateClient(");
    expect(source).toContain("plan-limit");
  });
});
