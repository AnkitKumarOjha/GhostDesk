import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { reconcileUnclaimedSubscriptions } from "@/lib/billing/reconcile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserAndWorkspace } from "@/lib/workspace";

/**
 * Only allow local, single-slash redirect targets (no open redirects). The
 * `next` param comes from a URL we control, but it's still attacker-reachable,
 * so validate it before redirecting.
 */
export function safeNextPath(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
}

/**
 * Shared server-side auth callback. Exchanges an OAuth/PKCE `code` (Google
 * sign-in, default magic link) or verifies a `token_hash` (custom email
 * template) for a session — using a server client that can set cookies — then
 * runs the workspace bootstrap so a first-time user lands on a ready dashboard,
 * and redirects to `next` (default /app). On any failure, or when the provider
 * hands back an error/error_description, it redirects to the sign-in page with
 * a message instead of leaving a `?code=` stuck in the URL.
 *
 * Backs both /auth/callback (OAuth) and /auth/confirm (email links) so the two
 * routes behave identically.
 */
export async function handleAuthCallback(request: NextRequest): Promise<never> {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  // Google/Supabase can bounce back with an error instead of a code (e.g. the
  // user cancelled consent, or the redirect URL wasn't allowlisted).
  const providerError =
    searchParams.get("error_description") ?? searchParams.get("error");
  if (providerError) {
    console.error("auth callback provider error:", providerError);
    redirect("/login?error=oauth");
  }

  const supabase = await createSupabaseServerClient();

  let exchanged = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    exchanged = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    exchanged = !error;
  }

  if (!exchanged) {
    redirect("/login?error=auth");
  }

  // First-login bootstrap: create the users + workspaces rows (idempotent,
  // linked by verified email so there are no duplicates). The /app layout runs
  // this too; doing it here means the dashboard is ready on arrival. Never let
  // a transient bootstrap error block a successful sign-in — the layout retries.
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.email) {
      const { workspace } = await ensureUserAndWorkspace({
        id: user.id,
        email: user.email,
        name:
          typeof user.user_metadata?.name === "string"
            ? user.user_metadata.name
            : null,
      });
      // Claim any purchase made logged-out with this email (D2).
      await reconcileUnclaimedSubscriptions(user.email, workspace.id);
    }
  } catch (error) {
    console.error("auth callback bootstrap failed (will retry on /app):", error);
  }

  redirect(next);
}
