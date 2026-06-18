import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, workspaces } from "@/db/schema";
import { logEvent } from "@/lib/events";

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
};

type WorkspaceRow = typeof workspaces.$inferSelect;

/**
 * Data access for the bootstrap, behind an interface so the no-duplicate
 * logic can be unit-tested without a live database.
 */
export interface WorkspaceStore {
  findUserIdByEmail(email: string): Promise<string | null>;
  insertUser(user: AuthUser): Promise<void>;
  findWorkspaceByOwner(ownerUserId: string): Promise<WorkspaceRow | null>;
  createWorkspace(ownerUserId: string, name: string): Promise<WorkspaceRow>;
  onWorkspaceCreated(workspaceId: string): Promise<void>;
}

const drizzleStore: WorkspaceStore = {
  async findUserIdByEmail(email) {
    const row = await getDb().query.users.findFirst({
      where: eq(users.email, email),
      columns: { id: true },
    });
    return row?.id ?? null;
  },
  async insertUser(user) {
    await getDb()
      .insert(users)
      .values({ id: user.id, email: user.email, name: user.name ?? null })
      .onConflictDoNothing();
  },
  async findWorkspaceByOwner(ownerUserId) {
    return (
      (await getDb().query.workspaces.findFirst({
        where: eq(workspaces.ownerUserId, ownerUserId),
      })) ?? null
    );
  },
  async createWorkspace(ownerUserId, name) {
    // New workspaces start on the unpaid Free plan (NOT Solo, which is paid).
    const [workspace] = await getDb()
      .insert(workspaces)
      .values({ ownerUserId, name, plan: "free", founding: false })
      .returning();
    return workspace;
  },
  async onWorkspaceCreated(workspaceId) {
    await logEvent("signup", { workspaceId, meta: { plan: "free" } });
  },
};

/**
 * Idempotent first-login bootstrap, shared by every sign-in method (magic
 * link, Google, email+password). Links by verified email: if a user row
 * already exists for this email (e.g. they first signed in with a different
 * provider), we reuse that account and its workspace instead of creating a
 * duplicate. Callers only reach here with a live session, which — with
 * Supabase email confirmation on — means the email is verified.
 */
export async function ensureUserAndWorkspace(
  authUser: AuthUser,
  store: WorkspaceStore = drizzleStore,
) {
  // Link by verified email: an existing user with this email is canonical,
  // even if this session's auth id differs (a second provider for one person).
  const existingUserId = await store.findUserIdByEmail(authUser.email);
  const canonicalUserId = existingUserId ?? authUser.id;

  if (!existingUserId) {
    await store.insertUser(authUser);
  }

  const existingWorkspace = await store.findWorkspaceByOwner(canonicalUserId);
  if (existingWorkspace) {
    return { workspace: existingWorkspace, created: false };
  }

  const displayName = authUser.name || authUser.email.split("@")[0];
  const workspace = await store.createWorkspace(
    canonicalUserId,
    `${displayName}'s workspace`,
  );
  await store.onWorkspaceCreated(workspace.id);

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
