import { describe, expect, it } from "vitest";
import {
  ensureUserAndWorkspace,
  type AuthUser,
  type WorkspaceStore,
} from "./workspace";

type WS = Awaited<ReturnType<WorkspaceStore["createWorkspace"]>>;

/** In-memory store mirroring the drizzle semantics (insert is by-id; lookups
 * by email and by owner). */
function makeStore() {
  const usersById = new Map<string, { id: string; email: string }>();
  const workspacesByOwner = new Map<string, WS>();
  const signupEvents: string[] = [];
  let seq = 0;

  const store: WorkspaceStore = {
    async findUserIdByEmail(email) {
      for (const u of usersById.values()) if (u.email === email) return u.id;
      return null;
    },
    async insertUser(user) {
      // onConflictDoNothing by primary key (id).
      if (!usersById.has(user.id)) {
        usersById.set(user.id, { id: user.id, email: user.email });
      }
    },
    async findWorkspaceByOwner(ownerUserId) {
      return workspacesByOwner.get(ownerUserId) ?? null;
    },
    async createWorkspace(ownerUserId, name) {
      const ws = {
        id: `ws-${++seq}`,
        ownerUserId,
        name,
        plan: "solo",
        founding: false,
        logoUrl: null,
        accentColor: null,
        createdAt: new Date(),
      } as unknown as WS;
      workspacesByOwner.set(ownerUserId, ws);
      return ws;
    },
    async onWorkspaceCreated(workspaceId) {
      signupEvents.push(workspaceId);
    },
  };

  return { store, usersById, workspacesByOwner, signupEvents };
}

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: "auth-1",
  email: "jordan@studio.com",
  name: "Jordan",
  ...over,
});

describe("ensureUserAndWorkspace", () => {
  it("creates a user + solo workspace on first sign-in and fires signup", async () => {
    const { store, usersById, signupEvents } = makeStore();
    const { workspace, created } = await ensureUserAndWorkspace(user(), store);

    expect(created).toBe(true);
    expect(workspace.plan).toBe("solo");
    expect(workspace.ownerUserId).toBe("auth-1");
    expect(workspace.name).toBe("Jordan's workspace");
    expect(usersById.size).toBe(1);
    expect(signupEvents).toEqual([workspace.id]);
  });

  it("is idempotent for a returning user (same id) — no second workspace", async () => {
    const { store, workspacesByOwner, signupEvents } = makeStore();
    const first = await ensureUserAndWorkspace(user(), store);
    const second = await ensureUserAndWorkspace(user(), store);

    expect(second.created).toBe(false);
    expect(second.workspace.id).toBe(first.workspace.id);
    expect(workspacesByOwner.size).toBe(1);
    expect(signupEvents).toHaveLength(1);
  });

  it("links a second provider with the same email to the same workspace", async () => {
    const { store, usersById, workspacesByOwner, signupEvents } = makeStore();
    // Magic link first.
    const magic = await ensureUserAndWorkspace(
      user({ id: "auth-magic" }),
      store,
    );
    // Google later: different auth id, SAME email.
    const google = await ensureUserAndWorkspace(
      user({ id: "auth-google", name: "Jordan W" }),
      store,
    );

    expect(google.created).toBe(false);
    expect(google.workspace.id).toBe(magic.workspace.id);
    // No duplicate user row or workspace, single signup event.
    expect(usersById.size).toBe(1);
    expect(workspacesByOwner.size).toBe(1);
    expect(signupEvents).toHaveLength(1);
  });

  it("falls back to the email prefix when no name is provided", async () => {
    const { store } = makeStore();
    const { workspace } = await ensureUserAndWorkspace(
      user({ name: null }),
      store,
    );
    expect(workspace.name).toBe("jordan's workspace");
  });
});
