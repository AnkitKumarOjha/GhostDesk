// Checkout entry (D2): /checkout?plan=solo|studio|founding. Builds the hosted
// Dodo static link via lib/billing and 302s to it. Works logged-in (the
// buyer's workspace id + email ride in Dodo metadata so the webhook matches
// instantly) AND logged-out (landing-page purchase — no workspace yet; the
// webhook records it as unclaimed and reconciles on that email's next login).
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

  // Logged-in: attach workspace + email so the webhook matches immediately.
  // Logged-out: proceed anonymously (reconciled by email post-purchase).
  let workspaceId: string | null = null;
  let email: string | null = null;
  if (user?.email) {
    const { workspace } = await ensureUserAndWorkspace({
      id: user.id,
      email: user.email,
      name:
        typeof user.user_metadata?.name === "string"
          ? user.user_metadata.name
          : null,
    });
    workspaceId = workspace.id;
    email = user.email;
  }

  const provider = getBillingProvider();
  let url: string | null = null;
  try {
    url = await provider.createCheckoutUrl({
      workspaceId,
      planChoice,
      email,
      successUrl: `${appUrl}/checkout/success?plan=${planChoice}`,
      cancelUrl: `${appUrl}/#pricing`,
    });
  } catch (error) {
    console.error("checkout link build failed:", error);
    redirect(user ? "/app/settings?billing=error" : "/#pricing");
  }

  if (!url) {
    // Only reached when the plan's hosted link is genuinely missing (Dodo not
    // configured, or DODO_LINK_<plan> unset) — log clearly so it's findable.
    console.warn(
      `checkout: no hosted link for plan "${planChoice}" (provider=${provider.name}). ` +
        `Set DODO_LINK_${planChoice.toUpperCase()} and the Dodo keys to enable in-app checkout.`,
    );
    redirect(user ? "/app/settings?billing=manual" : "/#pricing");
  }

  await logEvent("checkout_start", {
    workspaceId,
    meta: { plan: planChoice, provider: provider.name },
  });

  redirect(url);
}
