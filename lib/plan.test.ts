import { describe, expect, it } from "vitest";
import { canCreateClient, hasStudioFeatures, SOLO_CLIENT_LIMIT } from "./plan";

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
