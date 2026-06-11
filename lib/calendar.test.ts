import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  clientColorClass,
  CLIENT_COLOR_CLASSES,
  fromDateKey,
  isSameMonth,
  monthGrid,
  startOfWeek,
  toDateKey,
  weekDays,
} from "./calendar";

describe("date keys", () => {
  it("round-trips", () => {
    expect(toDateKey(fromDateKey("2026-06-11"))).toBe("2026-06-11");
  });
});

describe("startOfWeek", () => {
  it("returns Monday for a midweek day", () => {
    // 2026-06-11 is a Thursday → Monday is 2026-06-08
    expect(toDateKey(startOfWeek(fromDateKey("2026-06-11")))).toBe(
      "2026-06-08",
    );
  });

  it("returns the same day for a Monday", () => {
    expect(toDateKey(startOfWeek(fromDateKey("2026-06-08")))).toBe(
      "2026-06-08",
    );
  });

  it("handles Sundays (previous Monday)", () => {
    expect(toDateKey(startOfWeek(fromDateKey("2026-06-14")))).toBe(
      "2026-06-08",
    );
  });
});

describe("weekDays", () => {
  it("returns 7 consecutive days starting Monday", () => {
    const days = weekDays(fromDateKey("2026-06-11"));
    expect(days).toHaveLength(7);
    expect(toDateKey(days[0])).toBe("2026-06-08");
    expect(toDateKey(days[6])).toBe("2026-06-14");
  });
});

describe("monthGrid", () => {
  it("covers the whole month in full weeks", () => {
    const weeks = monthGrid(fromDateKey("2026-06-15"));
    const flat = weeks.flat();
    expect(flat.length % 7).toBe(0);
    // June 2026: 1st is a Monday, 30th is a Tuesday → 5 weeks
    expect(weeks).toHaveLength(5);
    expect(toDateKey(flat[0])).toBe("2026-06-01");
    expect(toDateKey(flat[flat.length - 1])).toBe("2026-07-05");
  });

  it("includes leading days from the previous month", () => {
    // May 2026 starts on a Friday
    const weeks = monthGrid(fromDateKey("2026-05-10"));
    expect(toDateKey(weeks[0][0])).toBe("2026-04-27");
  });
});

describe("addDays / addMonths / isSameMonth", () => {
  it("adds days across month boundaries", () => {
    expect(toDateKey(addDays(fromDateKey("2026-06-30"), 1))).toBe(
      "2026-07-01",
    );
  });

  it("adds months without overflow", () => {
    expect(toDateKey(addMonths(fromDateKey("2026-01-31"), 1))).toBe(
      "2026-02-01",
    );
  });

  it("compares months", () => {
    expect(
      isSameMonth(fromDateKey("2026-06-01"), fromDateKey("2026-06-30")),
    ).toBe(true);
    expect(
      isSameMonth(fromDateKey("2026-06-30"), fromDateKey("2026-07-01")),
    ).toBe(false);
  });
});

describe("clientColorClass", () => {
  it("is stable and wraps around the palette", () => {
    expect(clientColorClass(0)).toBe(CLIENT_COLOR_CLASSES[0]);
    expect(clientColorClass(CLIENT_COLOR_CLASSES.length)).toBe(
      CLIENT_COLOR_CLASSES[0],
    );
    expect(clientColorClass(3)).toBe(clientColorClass(3));
  });
});
