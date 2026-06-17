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

// Vercel Hobby only allows DAILY crons, so the dispatcher may run just once a
// day. nudgeDue is elapsed-time driven (not hourly-assuming), so it must still
// deliver both reminders, each exactly once, and never double-send.
describe("daily-cadence runs (Hobby plan)", () => {
  /** Walks a list of run times, advancing the persisted nudge count per send,
   * exactly as runNudgeSweep does (one nudge per link per run). */
  function simulateRuns(linkCreatedAt: Date, runTimes: Date[]) {
    let nudgesSent = 0;
    const fired: { atHours: number; n: number }[] = [];
    for (const now of runTimes) {
      const due = nudgeDue({ linkCreatedAt, nudgesSent, now });
      if (due !== null) {
        fired.push({
          atHours: (now.getTime() - linkCreatedAt.getTime()) / 3_600_000,
          n: due,
        });
        nudgesSent += 1;
      }
    }
    return fired;
  }

  it("fires the 24h and 48h nudge exactly once across daily 09:00 runs", () => {
    // Link sent 2026-06-01 10:00; cron fires daily at 09:00 UTC.
    const dailyRuns = [2, 3, 4, 5, 6].map(
      (day) => new Date(`2026-06-0${day}T09:00:00.000Z`),
    );
    const fired = simulateRuns(SENT_AT, dailyRuns);
    expect(fired.map((f) => f.n)).toEqual([1, 2]);
    // 24h nudge caught on the first run past 24h; 48h on the first past 48h.
    expect(fired[0].atHours).toBeGreaterThanOrEqual(24);
    expect(fired[1].atHours).toBeGreaterThanOrEqual(48);
  });

  it("a post sent 50h ago with no nudges sends ONE nudge (24h), not both", () => {
    // Single daily run finds a 50h-old link with 0 nudges.
    const due = nudgeDue({
      linkCreatedAt: SENT_AT,
      nudgesSent: 0,
      now: hoursLater(50),
    });
    // Exactly the next-due nudge — one email this run, not a double-send.
    expect(due).toBe(1);
  });

  it("catches the 48h nudge up on the next daily run after the 24h one", () => {
    // Day N (50h): nudge 1 recorded. Day N+1 (~74h): nudge 2 is now due.
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 1, now: hoursLater(74) }),
    ).toBe(2);
    // Both delivered, then it goes quiet forever.
    expect(
      nudgeDue({ linkCreatedAt: SENT_AT, nudgesSent: 2, now: hoursLater(98) }),
    ).toBeNull();
  });

  it("never skips or doubles even when a daily run is missed (96h gap)", () => {
    // Job didn't run for days; first run at 96h with 0 nudges → still one at a
    // time across runs, never both at once, never a third.
    const fired = simulateRuns(SENT_AT, [
      hoursLater(96),
      hoursLater(120),
      hoursLater(144),
    ]);
    expect(fired.map((f) => f.n)).toEqual([1, 2]);
  });
});
