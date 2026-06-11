import { describe, expect, it } from "vitest";
import {
  constantTimeEquals,
  DEFAULT_EXPIRY_DAYS,
  evaluateLink,
  generateApprovalToken,
  isTokenExpired,
  isValidTokenFormat,
  tokenExpiryDate,
  type ApprovalLinkRow,
} from "./approval-tokens";

const NOW = new Date("2026-06-11T12:00:00.000Z");

function makeLink(overrides: Partial<ApprovalLinkRow> = {}): ApprovalLinkRow {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    postId: "00000000-0000-0000-0000-000000000002",
    token: generateApprovalToken(),
    status: "active",
    expiresAt: tokenExpiryDate(NOW),
    nudgesEnabled: true,
    sentText: null,
    createdAt: NOW,
    ...overrides,
  };
}

describe("generateApprovalToken", () => {
  it("produces 43-char base64url strings (32 bytes)", () => {
    const token = generateApprovalToken();
    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("never repeats across many generations", () => {
    const tokens = new Set(
      Array.from({ length: 1000 }, () => generateApprovalToken()),
    );
    expect(tokens.size).toBe(1000);
  });
});

describe("isValidTokenFormat", () => {
  it("accepts generated tokens", () => {
    expect(isValidTokenFormat(generateApprovalToken())).toBe(true);
  });

  it("rejects wrong lengths", () => {
    expect(isValidTokenFormat("short")).toBe(false);
    expect(isValidTokenFormat(generateApprovalToken() + "x")).toBe(false);
    expect(isValidTokenFormat("")).toBe(false);
  });

  it("rejects non-base64url characters", () => {
    expect(isValidTokenFormat("!".repeat(43))).toBe(false);
    expect(isValidTokenFormat("a".repeat(42) + "+")).toBe(false);
    expect(isValidTokenFormat("a".repeat(42) + "=")).toBe(false);
  });
});

describe("constantTimeEquals", () => {
  it("matches equal strings", () => {
    const token = generateApprovalToken();
    expect(constantTimeEquals(token, token)).toBe(true);
  });

  it("rejects different strings of equal length", () => {
    expect(
      constantTimeEquals(generateApprovalToken(), generateApprovalToken()),
    ).toBe(false);
  });

  it("rejects different lengths without throwing", () => {
    expect(constantTimeEquals("abc", "abcd")).toBe(false);
    expect(constantTimeEquals("", "a")).toBe(false);
  });
});

describe("expiry", () => {
  it("defaults to 14 days", () => {
    expect(DEFAULT_EXPIRY_DAYS).toBe(14);
    const expiry = tokenExpiryDate(NOW);
    expect(expiry.getTime() - NOW.getTime()).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it("honors a custom expiry", () => {
    const expiry = tokenExpiryDate(NOW, 2);
    expect(expiry.getTime() - NOW.getTime()).toBe(2 * 24 * 60 * 60 * 1000);
  });

  it("is not expired before the deadline", () => {
    expect(isTokenExpired(tokenExpiryDate(NOW), NOW)).toBe(false);
  });

  it("is expired exactly at and after the deadline", () => {
    expect(isTokenExpired(NOW, NOW)).toBe(true);
    expect(isTokenExpired(new Date(NOW.getTime() - 1), NOW)).toBe(true);
  });

  it("never expires when expiresAt is null", () => {
    expect(isTokenExpired(null, NOW)).toBe(false);
  });
});

describe("evaluateLink", () => {
  it("accepts an active, unexpired link with the right token", () => {
    const link = makeLink();
    const result = evaluateLink(link, link.token, NOW);
    expect(result.ok).toBe(true);
  });

  it("rejects a missing candidate", () => {
    expect(evaluateLink(null, generateApprovalToken(), NOW)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects a malformed token before anything else", () => {
    const link = makeLink();
    expect(evaluateLink(link, "junk", NOW)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects a wrong token even against a real link", () => {
    const link = makeLink();
    expect(evaluateLink(link, generateApprovalToken(), NOW)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects a revoked link (revoke-on-resend kills old links)", () => {
    const link = makeLink({ status: "revoked" });
    expect(evaluateLink(link, link.token, NOW)).toEqual({
      ok: false,
      reason: "revoked",
    });
  });

  it("rejects an already-decided link", () => {
    const link = makeLink({ status: "decided" });
    expect(evaluateLink(link, link.token, NOW)).toEqual({
      ok: false,
      reason: "decided",
    });
  });

  it("rejects an expired link", () => {
    const link = makeLink({
      expiresAt: new Date(NOW.getTime() - 1000),
    });
    expect(evaluateLink(link, link.token, NOW)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("treats a link expiring later today as valid now", () => {
    const link = makeLink({
      expiresAt: new Date(NOW.getTime() + 60_000),
    });
    expect(evaluateLink(link, link.token, NOW).ok).toBe(true);
  });
});
