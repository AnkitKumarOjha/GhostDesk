// Checkout entry (D2.2): /checkout?plan=solo|studio|founding. Requires auth
// (so the buyer's workspace id rides in Dodo metadata); unauthenticated
// visitors are sent to login with a next= back to here. Creates the hosted
// checkout session on click and 302s to it.
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { getBillingProvider, type PlanChoice } from "@/lib/billing";
import { logEvent } from "@/lib/events";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserAndWorkspace } from "@/lib/workspace";

const PLAN_CHOICES: ReadonlySet<string> = new Set(["solo", "studio", "founding"]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const plan = searchParams.get("plan") ?? "";
  if (!PLAN_CHOICES.has(plan)) {
    redirect("/#pricing");
  }
  const planChoice = plan as PlanChoice;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    const next = `/checkout?plan=${planChoice}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const { workspace } = await ensureUserAndWorkspace({
    id: user.id,
    email: user.email,
    name:
      typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null,
  });

  const provider = getBillingProvider();
  let url: string | null = null;
  try {
    url = await provider.createCheckoutUrl({
      workspaceId: workspace.id,
      planChoice,
      email: user.email,
      successUrl: `${appUrl}/app/billing/success?plan=${planChoice}`,
      cancelUrl: `${appUrl}/app/settings?billing=cancelled`,
    });
  } catch (error) {
    console.error("checkout session creation failed:", error);
    redirect("/app/settings?billing=error");
  }

  if (!url) {
    // Manual mode (no Dodo configured) or no link set — fall back to settings.
    redirect("/app/settings?billing=manual");
  }

  await logEvent("checkout_start", {
    workspaceId: workspace.id,
    meta: { plan: planChoice, provider: provider.name },
  });

  redirect(url);
}
