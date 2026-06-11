import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, resetRateLimiter } from "./rate-limit";

const WINDOW = 60_000;
const T0 = 1_000_000;

beforeEach(() => {
  resetRateLimiter();
});

describe("rateLimit", () => {
  it("allows requests under the limit", () => {
    for (let i = 0; i < 5; i++) {
      expect(
        rateLimit("ip:1.2.3.4", { limit: 5, windowMs: WINDOW, now: T0 + i })
          .allowed,
      ).toBe(true);
    }
  });

  it("blocks the request over the limit", () => {
    for (let i = 0; i < 3; i++) {
      rateLimit("k", { limit: 3, windowMs: WINDOW, now: T0 });
    }
    const result = rateLimit("k", { limit: 3, windowMs: WINDOW, now: T0 + 1 });
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets after the window passes", () => {
    for (let i = 0; i < 3; i++) {
      rateLimit("k", { limit: 3, windowMs: WINDOW, now: T0 });
    }
    expect(
      rateLimit("k", { limit: 3, windowMs: WINDOW, now: T0 + WINDOW + 1 })
        .allowed,
    ).toBe(true);
  });

  it("tracks keys independently", () => {
    for (let i = 0; i < 3; i++) {
      rateLimit("a", { limit: 3, windowMs: WINDOW, now: T0 });
    }
    expect(rateLimit("a", { limit: 3, windowMs: WINDOW, now: T0 }).allowed).toBe(
      false,
    );
    expect(rateLimit("b", { limit: 3, windowMs: WINDOW, now: T0 }).allowed).toBe(
      true,
    );
  });

  it("reports remaining count", () => {
    expect(
      rateLimit("k", { limit: 2, windowMs: WINDOW, now: T0 }).remaining,
    ).toBe(1);
    expect(
      rateLimit("k", { limit: 2, windowMs: WINDOW, now: T0 }).remaining,
    ).toBe(0);
  });
});
