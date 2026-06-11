import { describe, expect, it } from "vitest";
import { MAX_NUDGES, NUDGE_SCHEDULE_HOURS, nudgeDue } from "./nudges";

const SENT_AT = new Date("2026-06-01T10:00:00.000Z");

function hoursLater(hours: number): Date {
  return new Date(SENT_AT.getTime() + hours * 3_600_000);
}

describe("nudge schedule", () => {
  it("is 24h and 48h, max 2", () => {
    expect(NUDGE_SCHEDULE_HOURS).toEqual([24, 48]);
    expect(MAX_NUDGES).toBe(2);
  });
});

describe("nudgeDue (injectable clock)", () => {
  it("sends nothing before 24h", () => {
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 0, now: hoursLater(23.9) }),
    ).toBeNull();
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 0, now: hoursLater(1) }),
    ).toBeNull();
  });

  it("sends nudge 1 at 24h", () => {
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 0, now: hoursLater(24) }),
    ).toBe(1);
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 0, now: hoursLater(30) }),
    ).toBe(1);
  });

  it("does not send nudge 2 before 48h even after nudge 1", () => {
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 1, now: hoursLater(47.9) }),
    ).toBeNull();
  });

  it("sends nudge 2 at 48h", () => {
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 1, now: hoursLater(48) }),
    ).toBe(2);
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 1, now: hoursLater(72) }),
    ).toBe(2);
  });

  it("NEVER fires a third nudge, no matter how much time passes", () => {
    for (const hours of [49, 72, 100, 240, 1000, 10_000]) {
      expect(
        nudgeDue({
          linkCreatedAt: SENT_AT,
          nudgesSent: 2,
          now: hoursLater(hours),
        }),
      ).toBeNull();
    }
  });

  it("stays null for counts beyond the max (defensive)", () => {
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 3, now: hoursLater(500) }),
    ).toBeNull();
  });

  it("walks the full lifecycle hour by hour without over-sending", () => {
    let nudgesSent = 0;
    const fired: { hour: number; n: number }[] = [];
    for (let hour = 0; hour <= 200; hour++) {
      const due = nudgeDue({
        linkCreatedAt: SENT_AT,
        nudgesSent,
        now: hoursLater(hour),
      });
      if (due !== null) {
        fired.push({ hour, n: due });
        nudgesSent += 1;
      }
    }
    expect(fired).toEqual([
      { hour: 24, n: 1 },
      { hour: 48, n: 2 },
    ]);
  });
});
