"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { workspaces } from "@/db/schema";
import { isAdminEmail } from "@/lib/admin";
import { requireWorkspace } from "@/lib/auth";
import { applyBillingEvent } from "@/lib/billing";
import { logEvent } from "@/lib/events";

export async function requireAdmin() {
  const session = await requireWorkspace();
  if (!isAdminEmail(session.user.email)) {
    redirect("/app");
  }
  return session;
}

/**
 * Manual-mode plan toggle (SPEC §3): goes through the same billing interface
 * a webhook would, so subscriptions rows and plan_changed events stay
 * consistent across modes.
 */
export async function setWorkspacePlanAction(
  workspaceId: string,
  plan: string,
) {
  await requireAdmin();
  if (plan !== "solo" && plan !== "studio") {
    redirect("/admin?error=bad-plan");
  }

  await applyBillingEvent({
    type: "subscription_updated",
    externalId: `manual:${workspaceId}`,
    workspaceId,
    plan,
    status: "active",
    currentPeriodEnd: null,
  });

  revalidatePath("/admin");
  redirect("/admin?saved=1");
}

/**
 * Founding flag (SPEC §3): applied manually by admin for the first ~20
 * customers. Grants Studio features with the price locked; the stored plan
 * is left untouched.
 */
export async function toggleFoundingAction(workspaceId: string) {
  await requireAdmin();
  const db = getDb();

  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.id, workspaceId),
  });
  if (!workspace) {
    redirect("/admin?error=not-found");
  }

  await db
    .update(workspaces)
    .set({ founding: !workspace.founding })
    .where(eq(workspaces.id, workspaceId));

  await logEvent("plan_changed", {
    workspaceId,
    meta: { founding: !workspace.founding, plan: workspace.plan },
  });

  revalidatePath("/admin");
  redirect("/admin?saved=1");
}
