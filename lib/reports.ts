// Monthly report compiler (SPEC §4.14): pure aggregation over a month's
// published posts + metrics. Pipeline numbers (DMs, leads, meetings) are
// framed first everywhere — that's the value story, not vanity metrics.

export interface ReportPostRow {
  postId: string;
  text: string;
  publishedAt: Date;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  dms: number | null;
  leads: number | null;
  meetings: number | null;
}

export interface ReportTotals {
  impressions: number;
  reactions: number;
  comments: number;
  reposts: number;
  dms: number;
  leads: number;
  meetings: number;
}

export interface MonthSummary {
  postCount: number;
  totals: ReportTotals;
  /** Highest impressions; ties keep the earlier post. Null when no data. */
  bestPost: ReportPostRow | null;
}

/** "2026-06" → [2026-06-01, 2026-07-01) in UTC. */
export function monthRange(month: string): { start: Date; end: Date } {
  const match = month.match(/^(\d{4})-(\d{2})$/);
  if (!match) throw new Error(`invalid month "${month}", expected YYYY-MM`);
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    throw new Error(`invalid month "${month}"`);
  }
  return {
    start: new Date(Date.UTC(year, monthIndex, 1)),
    end: new Date(Date.UTC(year, monthIndex + 1, 1)),
  };
}

/** First day of the month as the canonical reports.month value. */
export function monthKey(month: string): string {
  monthRange(month); // validate
  return `${month}-01`;
}

export function formatMonth(month: string): string {
  const { start } = monthRange(month);
  return start.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Last `count` months as YYYY-MM, newest first, starting from `from`. */
export function recentMonths(from: Date, count: number): string[] {
  const months: string[] = [];
  let year = from.getUTCFullYear();
  let monthIndex = from.getUTCMonth();
  for (let i = 0; i < count; i++) {
    months.push(`${year}-${String(monthIndex + 1).padStart(2, "0")}`);
    monthIndex--;
    if (monthIndex < 0) {
      monthIndex = 11;
      year--;
    }
  }
  return months;
}

export function summarizeMonth(rows: ReportPostRow[]): MonthSummary {
  const totals: ReportTotals = {
    impressions: 0,
    reactions: 0,
    comments: 0,
    reposts: 0,
    dms: 0,
    leads: 0,
    meetings: 0,
  };
  let bestPost: ReportPostRow | null = null;
  for (const row of rows) {
    totals.impressions += row.impressions ?? 0;
    totals.reactions += row.reactions ?? 0;
    totals.comments += row.comments ?? 0;
    totals.reposts += row.reposts ?? 0;
    totals.dms += row.dms ?? 0;
    totals.leads += row.leads ?? 0;
    totals.meetings += row.meetings ?? 0;
    if (
      row.impressions != null &&
      (bestPost?.impressions == null || row.impressions > bestPost.impressions)
    ) {
      bestPost = row;
    }
  }
  return { postCount: rows.length, totals, bestPost };
}
