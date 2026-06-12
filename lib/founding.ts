// Founding-spots counter (TASKS_POLISH integrity rule: must read from the DB,
// never a hardcoded marketing number). D2.4 extends this to count active
// founding subscriptions with a 60s cache; for now it reads the source of
// truth that exists — workspaces flagged founding.
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { workspaces } from "@/db/schema";

export function foundingLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.FOUNDING_LIMIT);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 20;
}

export async function foundingClaimedCount(): Promise<number> {
  return getDb().$count(workspaces, eq(workspaces.founding, true));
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
