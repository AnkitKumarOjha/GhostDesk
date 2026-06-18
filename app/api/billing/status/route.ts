// Lightweight plan-status poll for the /checkout/success page (D2). The webhook
// is the source of truth and can lag a few seconds behind the redirect, so the
// success page polls this until an active subscription shows up. Authenticated
// + cheap; never the gate for access.
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { subscriptions } from "@/db/schema";
import { getOptionalWorkspace } from "@/lib/auth";

export async function GET() {
  const session = await getOptionalWorkspace();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, active: false, plan: null, founding: false },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const { workspace } = session;
  // An active subscription row is what proves the webhook landed — the
  // workspace.plan default is "solo", so a paid Solo can't be told apart from a
  // brand-new free workspace by plan alone.
  const activeSub = await getDb().query.subscriptions.findFirst({
    where: and(
      eq(subscriptions.workspaceId, workspace.id),
      eq(subscriptions.status, "active"),
    ),
    columns: { id: true },
  });

  return NextResponse.json(
    {
      authenticated: true,
      active: Boolean(activeSub),
      plan: workspace.plan,
      founding: workspace.founding,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
