// Pure date helpers for the master calendar. All math is done in UTC on
// "YYYY-MM-DD" date keys to match the `date` column in posts.scheduled_for.

export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

/** Monday-start week. */
export function startOfWeek(date: Date): Date {
  const day = date.getUTCDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * Full weeks (Mon–Sun) covering the anchor's month: 4–6 rows of 7 days,
 * including leading/trailing days from adjacent months.
 */
export function monthGrid(anchor: Date): Date[][] {
  const first = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1),
  );
  const last = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0),
  );
  const start = startOfWeek(first);
  const weeks: Date[][] = [];
  let cursor = start;
  while (cursor <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)));
    cursor = addDays(cursor, 7);
  }
  return weeks;
}

export function isSameMonth(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth()
  );
}

export function hoursSince(date: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - date.getTime()) / 3_600_000);
}

// Deterministic per-client colors: stable order index → palette class.
export const CLIENT_COLOR_CLASSES = [
  "bg-blue-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-lime-600",
  "bg-fuchsia-500",
  "bg-orange-500",
  "bg-teal-500",
] as const;

export function clientColorClass(index: number): string {
  return CLIENT_COLOR_CLASSES[
    ((index % CLIENT_COLOR_CLASSES.length) + CLIENT_COLOR_CLASSES.length) %
      CLIENT_COLOR_CLASSES.length
  ];
}
