// One-off backfill (Free plan, Task 1). Run ONCE after migration 0013 has
// added the "free" enum value:
//
//   npm run backfill:free
//
// Postgres won't let a freshly-added enum value be USED in the same transaction
// that added it, and drizzle runs all pending migrations in one transaction —
// so the value-using work (set the column default, move rows) lives here, in a
// separate process after 0013 has committed. Idempotent + safe to re-run.
//
// What it does:
//  1. Sets the workspaces.plan column default to 'free'.
//  2. Moves any workspace still on the (paid) Solo plan to Free UNLESS it has a
//     real active subscription or the founding flag — i.e. unpaid accounts that
//     were wrongly defaulted to Solo before Free existed. Logs exactly what moved.
import { and, eq, notExists, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { subscriptions, workspaces } from "@/db/schema";
import { loadEnv } from "@/lib/load-env";

async function main() {
  loadEnv();
  const db = getDb();

  // 1. New default for any future insert that omits plan.
  await db.execute(
    sql`ALTER TABLE "workspaces" ALTER COLUMN "plan" SET DEFAULT 'free'`,
  );
  console.log("✓ workspaces.plan default set to 'free'");

  // 2. Move unpaid ex-Solo workspaces to Free. Never touch a workspace with an
  //    active subscription or the founding flag (those are real paying users).
  const moved = await db
    .update(workspaces)
    .set({ plan: "free" })
    .where(
      and(
        eq(workspaces.plan, "solo"),
        eq(workspaces.founding, false),
        notExists(
          db
            .select({ one: sql`1` })
            .from(subscriptions)
            .where(
              and(
                eq(subscriptions.workspaceId, workspaces.id),
                eq(subscriptions.status, "active"),
              ),
            ),
        ),
      ),
    )
    .returning({ id: workspaces.id, name: workspaces.name });

  console.log(`✓ moved ${moved.length} unpaid Solo workspace(s) to Free`);
  for (const w of moved) {
    console.log(`    - ${w.id}  ${w.name}`);
  }
  if (moved.length === 0) {
    console.log("    (none — nothing to backfill)");
  }

  process.exit(0);
}

main().catch((error) => {
  console.error("backfill failed:", error);
  process.exit(1);
});
