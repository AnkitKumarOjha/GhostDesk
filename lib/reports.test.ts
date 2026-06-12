import { describe, expect, it } from "vitest";
import {
  formatMonth,
  monthKey,
  monthRange,
  recentMonths,
  summarizeMonth,
  type ReportPostRow,
} from "./reports";

function row(overrides: Partial<ReportPostRow> = {}): ReportPostRow {
  return {
    postId: "p1",
    text: "post",
    publishedAt: new Date("2026-06-10T08:00:00Z"),
    impressions: null,
    reactions: null,
    comments: null,
    reposts: null,
    dms: null,
    leads: null,
    meetings: null,
    ...overrides,
  };
}

describe("monthRange / monthKey / formatMonth", () => {
  it("covers the month including year rollover", () => {
    const june = monthRange("2026-06");
    expect(june.start.toISOString()).toBe("2026-06-01T00:00:00.000Z");
    expect(june.end.toISOString()).toBe("2026-07-01T00:00:00.000Z");

    const december = monthRange("2025-12");
    expect(december.end.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("rejects malformed months", () => {
    expect(() => monthRange("2026-13")).toThrow(/invalid month/);
    expect(() => monthRange("June 2026")).toThrow(/invalid month/);
  });

  it("formats the canonical key and label", () => {
    expect(monthKey("2026-06")).toBe("2026-06-01");
    expect(formatMonth("2026-06")).toBe("June 2026");
  });
});

describe("recentMonths", () => {
  it("lists months newest-first across year boundaries", () => {
    expect(recentMonths(new Date(Date.UTC(2026, 1, 15)), 4)).toEqual([
      "2026-02",
      "2026-01",
      "2025-12",
      "2025-11",
    ]);
  });
});

describe("summarizeMonth", () => {
  it("sums all seven metrics treating nulls as zero", () => {
    const summary = summarizeMonth([
      row({ impressions: 1000, dms: 2, leads: 1 }),
      row({ postId: "p2", impressions: 500, reactions: 40, meetings: 1 }),
      row({ postId: "p3" }),
    ]);
    expect(summary.postCount).toBe(3);
    expect(summary.totals).toEqual({
      impressions: 1500,
      reactions: 40,
      comments: 0,
      reposts: 0,
      dms: 2,
      leads: 1,
      meetings: 1,
    });
  });

  it("picks the best post by impressions, ignoring posts without data", () => {
    const best = row({ postId: "winner", impressions: 900 });
    const summary = summarizeMonth([
      row({ postId: "p1", impressions: 200 }),
      best,
      row({ postId: "p3" }),
    ]);
    expect(summary.bestPost?.postId).toBe("winner");
  });

  it("returns null best post when no post has impressions", () => {
    expect(summarizeMonth([row(), row({ postId: "p2" })]).bestPost).toBeNull();
    expect(summarizeMonth([]).bestPost).toBeNull();
  });
});
