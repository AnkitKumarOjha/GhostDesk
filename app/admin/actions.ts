"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdminEmail } from "@/lib/admin";
import { requireWorkspace } from "@/lib/auth";
import { applyBillingEvent } from "@/lib/billing";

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
