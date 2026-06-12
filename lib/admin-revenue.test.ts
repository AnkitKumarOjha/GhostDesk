import { describe, expect, it } from "vitest";
import {
  activeByPlan,
  arrCents,
  formatUsd,
  monthlyCents,
  mrrByWeek,
  mrrCents,
  type SubLike,
} from "./admin-revenue";

const sub = (over: Partial<SubLike> = {}): SubLike => ({
  plan: "studio",
  founding: false,
  status: "active",
  createdAt: new Date("2026-05-01T00:00:00Z"),
  ...over,
});

describe("monthlyCents", () => {
  it("prices each plan, normalizing founding to monthly", () => {
    expect(monthlyCents({ plan: "solo", founding: false })).toBe(4900);
    expect(monthlyCents({ plan: "studio", founding: false })).toBe(11900);
    expect(monthlyCents({ plan: "studio", founding: true })).toBe(2417);
    expect(monthlyCents({ plan: null, founding: false })).toBe(0);
  });
});

describe("mrrCents / arrCents", () => {
  it("sums only active subscriptions", () => {
    const subs = [
      sub({ plan: "studio" }),
      sub({ plan: "solo" }),
      sub({ plan: "studio", status: "canceled" }),
    ];
    expect(mrrCents(subs)).toBe(11900 + 4900);
    expect(arrCents(subs)).toBe((11900 + 4900) * 12);
  });
});

describe("activeByPlan", () => {
  it("splits founding out of studio", () => {
    expect(
      activeByPlan([
        sub({ plan: "studio", founding: true }),
        sub({ plan: "studio" }),
        sub({ plan: "solo" }),
        sub({ plan: "solo", status: "canceled" }),
      ]),
    ).toEqual({ solo: 1, studio: 1, founding: 1 });
  });
});

describe("formatUsd", () => {
  it("renders whole dollars with separators", () => {
    expect(formatUsd(123456)).toBe("$1,235");
    expect(formatUsd(0)).toBe("$0");
  });
});

describe("mrrByWeek", () => {
  it("accumulates active MRR by acquisition week", () => {
    const now = new Date("2026-06-12T00:00:00Z");
    const result = mrrByWeek(
      [
        sub({ plan: "studio", createdAt: new Date("2026-05-26T00:00:00Z") }),
        sub({ plan: "solo", createdAt: new Date("2026-06-09T00:00:00Z") }),
      ],
      3,
      now,
    );
    // Week ending around 2026-06-01 includes only the studio sub.
    expect(result[0].mrrCents).toBe(11900);
    // Latest week includes both.
    expect(result[result.length - 1].mrrCents).toBe(11900 + 4900);
  });
});
