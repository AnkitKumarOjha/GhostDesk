// Manage billing (D2.5): opens the Dodo customer portal for the workspace's
// subscription. Session is created on click. Falls back to settings (which
// shows cancel/change instructions + mailto) when no portal is available.
import { redirect } from "next/navigation";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { getBillingProvider } from "@/lib/billing";

export async function GET() {
  const { workspace } = await requireWorkspace();

  const subscription = await getDb().query.subscriptions.findFirst({
    where: and(
      eq(subscriptions.workspaceId, workspace.id),
      isNotNull(subscriptions.customerId),
    ),
    orderBy: [desc(subscriptions.createdAt)],
  });

  const provider = getBillingProvider();
  const unavailable = "/app/settings?billing=portal-unavailable";
  if (!subscription?.customerId || !provider.customerPortalUrl) {
    redirect(unavailable);
  }

  // Build the URL inside try/catch, but call redirect() outside it — redirect
  // throws a control-flow signal that must not be swallowed by the catch.
  let url: string | null = null;
  try {
    url = await provider.customerPortalUrl({
      customerId: subscription.customerId,
    });
  } catch (error) {
    console.error("customer portal session failed:", error);
  }
  redirect(url ?? unavailable);
}
