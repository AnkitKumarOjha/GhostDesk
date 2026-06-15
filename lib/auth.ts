import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserAndWorkspace } from "@/lib/workspace";

/**
 * For server actions and pages under /app: returns the authed user and their
 * workspace, redirecting to /login when unauthenticated.
 */
export async function requireWorkspace() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect("/login");
  }

  const { workspace } = await ensureUserAndWorkspace({
    id: user.id,
    email: user.email,
    name:
      typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null,
  });

  return { user, workspace };
}

/**
 * Like requireWorkspace but returns null instead of redirecting when there's
 * no session — for endpoints serving both logged-in and logged-out callers
 * (e.g. the support chat on public pages).
 */
export async function getOptionalWorkspace() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) return null;

  const { workspace } = await ensureUserAndWorkspace({
    id: user.id,
    email: user.email,
    name:
      typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null,
  });
  return { user, workspace };
}
