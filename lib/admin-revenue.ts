// Revenue math for the admin panel (D3). Directional — the Dodo dashboard is
// the source of truth. Prices are our own product facts; founding ($290/yr) is
// normalized to a monthly figure for MRR.
import { recentWeekKeys } from "@/lib/admin-metrics";

export const PLAN_MONTHLY_CENTS: Record<string, number> = {
  solo: 4900, // $49/mo
  studio: 11900, // $119/mo
};
export const FOUNDING_MONTHLY_CENTS = Math.round(29000 / 12); // $290/yr → ~$24.17/mo

export interface SubLike {
  plan: string | null;
  founding: boolean;
  status: string | null;
  createdAt: Date;
}

/** Monthly revenue contribution of one subscription, in cents. */
export function monthlyCents(sub: { plan: string | null; founding: boolean }): number {
  if (sub.founding) return FOUNDING_MONTHLY_CENTS;
  return sub.plan ? (PLAN_MONTHLY_CENTS[sub.plan] ?? 0) : 0;
}

export function isActiveStatus(status: string | null): boolean {
  return status === "active";
}

/** MRR in cents from currently-active subscriptions. */
export function mrrCents(subs: SubLike[]): number {
  return subs
    .filter((s) => isActiveStatus(s.status))
    .reduce((total, s) => total + monthlyCents(s), 0);
}

export function arrCents(subs: SubLike[]): number {
  return mrrCents(subs) * 12;
}

/** "$1,234" — whole dollars, rounded. */
export function formatUsd(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

/** Active-subscription counts by display plan (founding split out). */
export function activeByPlan(subs: SubLike[]): Record<string, number> {
  const counts: Record<string, number> = { solo: 0, studio: 0, founding: 0 };
  for (const sub of subs) {
    if (!isActiveStatus(sub.status)) continue;
    if (sub.founding) counts.founding += 1;
    else if (sub.plan === "studio") counts.studio += 1;
    else if (sub.plan === "solo") counts.solo += 1;
  }
  return counts;
}

/**
 * Directional MRR by week: for each recent week, sum the monthly value of
 * active subscriptions that had started by that week's end. Does not subtract
 * mid-history cancellations (we don't store per-week status), so it trends MRR
 * by acquisition — labeled directional in the UI.
 */
export function mrrByWeek(
  subs: SubLike[],
  weeks: number,
  now: Date = new Date(),
): { week: string; mrrCents: number }[] {
  const active = subs.filter((s) => isActiveStatus(s.status));
  return recentWeekKeys(now, weeks).map((week) => {
    const weekEnd = new Date(`${week}T00:00:00Z`);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
    const total = active
      .filter((s) => s.createdAt < weekEnd)
      .reduce((sum, s) => sum + monthlyCents(s), 0);
    return { week, mrrCents: total };
  });
}
