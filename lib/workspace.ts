import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, workspaces } from "@/db/schema";
import { logEvent } from "@/lib/events";

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
};

/**
 * Idempotent first-login bootstrap: ensures a users row (id = Supabase auth
 * uid) and a workspace (plan=solo, founding=false) exist for this user.
 * Returns the workspace and whether it was created on this call.
 */
export async function ensureUserAndWorkspace(authUser: AuthUser) {
  const db = getDb();

  await db
    .insert(users)
    .values({
      id: authUser.id,
      email: authUser.email,
      name: authUser.name ?? null,
    })
    .onConflictDoNothing();

  const existing = await db.query.workspaces.findFirst({
    where: eq(workspaces.ownerUserId, authUser.id),
  });
  if (existing) {
    return { workspace: existing, created: false };
  }

  const displayName = authUser.name || authUser.email.split("@")[0];
  const [workspace] = await db
    .insert(workspaces)
    .values({
      ownerUserId: authUser.id,
      name: `${displayName}'s workspace`,
      plan: "solo",
      founding: false,
    })
    .returning();

  await logEvent("signup", { workspaceId: workspace.id });

  return { workspace, created: true };
}

/** Returns the authed user's workspace or null. */
export async function getWorkspaceForUser(userId: string) {
  const db = getDb();
  return (
    (await db.query.workspaces.findFirst({
      where: eq(workspaces.ownerUserId, userId),
    })) ?? null
  );
}
