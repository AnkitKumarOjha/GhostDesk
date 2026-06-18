// Founding-spots counter (TASKS_POLISH integrity rule: must read from the DB,
// never a hardcoded marketing number). Counts workspaces flagged founding —
// the webhook sets the flag on a founding subscription going active and clears
// it on cancel, so this is "active founding members". The count is cached 60s
// (D2.4); the landing page is also ISR at 60s, so a purchase reflects within
// the window.
import { unstable_cache } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { unclaimedSubscriptions, workspaces } from "@/db/schema";

export const FOUNDING_CACHE_TAG = "founding-spots";

export function foundingLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.FOUNDING_LIMIT);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 20;
}

async function countFoundingWorkspaces(): Promise<number> {
  const db = getDb();
  // Active founding workspaces, plus founding purchases still unclaimed (a
  // logged-out buyer who hasn't logged in yet) so spots can't be oversold.
  // Claimed unclaimed rows become workspace.founding, so there's no double
  // count. Run sequentially (not Promise.all) to use one pooled connection.
  const claimed = await db.$count(workspaces, eq(workspaces.founding, true));
  const pending = await db.$count(
    unclaimedSubscriptions,
    and(
      eq(unclaimedSubscriptions.founding, true),
      eq(unclaimedSubscriptions.status, "active"),
      isNull(unclaimedSubscriptions.claimedAt),
    ),
  );
  return claimed + pending;
}

const cachedFoundingCount = unstable_cache(
  countFoundingWorkspaces,
  ["founding-claimed-count"],
  { revalidate: 60, tags: [FOUNDING_CACHE_TAG] },
);

export async function foundingClaimedCount(): Promise<number> {
  return cachedFoundingCount();
}

export interface FoundingStatus {
  limit: number;
  claimed: number;
  left: number;
  soldOut: boolean;
}

export async function getFoundingStatus(): Promise<FoundingStatus> {
  const limit = foundingLimit();
  const claimed = await foundingClaimedCount();
  const left = Math.max(0, limit - claimed);
  return { limit, claimed, left, soldOut: left === 0 };
}
