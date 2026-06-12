// Pure aggregation helpers for the /admin metrics page (SPEC §4.16).

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Monday of the UTC week containing `date`, as YYYY-MM-DD. */
export function weekKey(date: Date): string {
  const utc = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = utc.getUTCDay(); // 0 = Sunday
  const sinceMonday = (day + 6) % 7;
  utc.setUTCDate(utc.getUTCDate() - sinceMonday);
  return utc.toISOString().slice(0, 10);
}

/** The last `weeks` week keys, oldest first, ending with the current week. */
export function recentWeekKeys(now: Date, weeks: number): string[] {
  const keys: string[] = [];
  const monday = new Date(`${weekKey(now)}T00:00:00Z`);
  for (let i = weeks - 1; i >= 0; i--) {
    const week = new Date(monday);
    week.setUTCDate(monday.getUTCDate() - i * 7);
    keys.push(week.toISOString().slice(0, 10));
  }
  return keys;
}

export function weeklyCounts(
  dates: Date[],
  weeks: number,
  now: Date = new Date(),
): { week: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const date of dates) {
    const key = weekKey(date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return recentWeekKeys(now, weeks).map((week) => ({
    week,
    count: counts.get(week) ?? 0,
  }));
}

export function weeklyAverages(
  points: { at: Date; value: number }[],
  weeks: number,
  now: Date = new Date(),
): { week: string; avg: number | null }[] {
  const buckets = new Map<string, number[]>();
  for (const point of points) {
    const key = weekKey(point.at);
    buckets.set(key, [...(buckets.get(key) ?? []), point.value]);
  }
  return recentWeekKeys(now, weeks).map((week) => {
    const values = buckets.get(week);
    return {
      week,
      avg: values
        ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) /
          100
        : null,
    };
  });
}
