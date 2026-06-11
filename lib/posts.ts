import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients, posts, statusHistory } from "@/db/schema";
import type { PostStatus } from "@/lib/post-status";

/** Fetches a post only if it belongs to the given workspace. */
export async function getPostForWorkspace(postId: string, workspaceId: string) {
  const db = getDb();
  const [row] = await db
    .select({ post: posts, client: clients })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .where(and(eq(posts.id, postId), eq(clients.workspaceId, workspaceId)));
  return row ?? null;
}

/**
 * Sets a post's status and records the transition in status_history.
 * All status changes must go through here so the history stays complete.
 */
export async function transitionPostStatus(opts: {
  postId: string;
  from: PostStatus | null;
  to: PostStatus;
  extra?: Partial<typeof posts.$inferInsert>;
}) {
  const db = getDb();
  await db
    .update(posts)
    .set({ status: opts.to, updatedAt: new Date(), ...opts.extra })
    .where(eq(posts.id, opts.postId));
  await db.insert(statusHistory).values({
    postId: opts.postId,
    from: opts.from,
    to: opts.to,
  });
}
