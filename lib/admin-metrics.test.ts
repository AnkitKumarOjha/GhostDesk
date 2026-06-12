import { describe, expect, it } from "vitest";
import {
  median,
  recentWeekKeys,
  weekKey,
  weeklyAverages,
  weeklyCounts,
} from "./admin-metrics";

describe("median", () => {
  it("handles odd, even, and empty inputs", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([7])).toBe(7);
    expect(median([])).toBeNull();
  });
});

describe("weekKey", () => {
  it("returns the UTC Monday of the week", () => {
    expect(weekKey(new Date("2026-06-12T10:00:00Z"))).toBe("2026-06-08"); // Friday
    expect(weekKey(new Date("2026-06-08T00:00:00Z"))).toBe("2026-06-08"); // Monday
    expect(weekKey(new Date("2026-06-14T23:59:59Z"))).toBe("2026-06-08"); // Sunday
  });
});

describe("recentWeekKeys", () => {
  it("lists consecutive Mondays oldest-first ending at the current week", () => {
    expect(recentWeekKeys(new Date("2026-06-12T00:00:00Z"), 3)).toEqual([
      "2026-05-25",
      "2026-06-01",
      "2026-06-08",
    ]);
  });
});

describe("weeklyCounts", () => {
  it("buckets dates into weeks and zero-fills missing ones", () => {
    const now = new Date("2026-06-12T00:00:00Z");
    const result = weeklyCounts(
      [
        new Date("2026-06-09T08:00:00Z"),
        new Date("2026-06-10T08:00:00Z"),
        new Date("2026-05-26T08:00:00Z"),
      ],
      3,
      now,
    );
    expect(result).toEqual([
      { week: "2026-05-25", count: 1 },
      { week: "2026-06-01", count: 0 },
      { week: "2026-06-08", count: 2 },
    ]);
  });
});

describe("weeklyAverages", () => {
  it("averages values per week, null when empty", () => {
    const now = new Date("2026-06-12T00:00:00Z");
    const result = weeklyAverages(
      [
        { at: new Date("2026-06-09T00:00:00Z"), value: 0.2 },
        { at: new Date("2026-06-10T00:00:00Z"), value: 0.4 },
      ],
      2,
      now,
    );
    expect(result).toEqual([
      { week: "2026-06-01", avg: null },
      { week: "2026-06-08", avg: 0.3 },
    ]);
  });
});
