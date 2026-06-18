// Unclaimed-purchase reconciliation (D2). A logged-out landing-page buyer has
// no workspace when their webhook lands, so the purchase is parked in
// unclaimed_subscriptions keyed by the buyer's email. On that email's next
// login we claim it into their workspace. Both steps are idempotent.
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { unclaimedSubscriptions } from "@/db/schema";
import type { Plan } from "@/lib/plan";
import {
  applyBillingEvent,
  billingEventFromUnclaimed,
  type UnclaimedEvent,
} from "./index";

/** Records an unclaimed purchase, idempotent by provider subscription id. */
export async function upsertUnclaimedSubscription(
  unclaimed: UnclaimedEvent,
  payload: unknown,
): Promise<void> {
  const db = getDb();
  const set = {
    email: unclaimed.email.toLowerCase(),
    plan: unclaimed.plan,
    founding: unclaimed.founding,
    status: unclaimed.canceled ? "canceled" : unclaimed.status,
    currentPeriodEnd: unclaimed.currentPeriodEnd,
    customerId: unclaimed.customerId,
    payload: payload as object,
  };
  await db
    .insert(unclaimedSubscriptions)
    .values({ provider: "dodo", externalId: unclaimed.externalId, ...set })
    .onConflictDoUpdate({ target: unclaimedSubscriptions.externalId, set });
}

/**
 * Claims every unclaimed subscription for this email into the workspace.
 * Returns the number claimed. Never throws — a billing hiccup must not block a
 * successful login.
 */
export async function reconcileUnclaimedSubscriptions(
  email: string,
  workspaceId: string,
): Promise<number> {
  try {
    const db = getDb();
    const pending = await db.query.unclaimedSubscriptions.findMany({
      where: and(
        eq(unclaimedSubscriptions.email, email.toLowerCase()),
        isNull(unclaimedSubscriptions.claimedAt),
      ),
    });

    let claimed = 0;
    for (const row of pending) {
      await applyBillingEvent(
        billingEventFromUnclaimed(
          { ...row, plan: row.plan as Plan | null },
          workspaceId,
        ),
      );
      await db
        .update(unclaimedSubscriptions)
        .set({ claimedAt: new Date(), claimedWorkspaceId: workspaceId })
        .where(eq(unclaimedSubscriptions.id, row.id));
      claimed += 1;
    }
    return claimed;
  } catch (error) {
    console.error("reconcileUnclaimedSubscriptions failed:", error);
    return 0;
  }
}
