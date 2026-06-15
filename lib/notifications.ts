// In-app notification feed (D4.2). Workspace-scoped, server-side only.
// Best-effort: creating a notification never throws into the mutation that
// triggered it.
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications, users, workspaces } from "@/db/schema";
import { adminEmails } from "@/lib/admin";

export type NotificationType =
  | "approval_approved"
  | "approval_changes"
  | "nudge_sent"
  | "payment_failed"
  | "founding_member_joined"
  | "chat_message";

export async function createNotification(opts: {
  workspaceId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  href?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getDb().insert(notifications).values({
      workspaceId: opts.workspaceId,
      type: opts.type,
      title: opts.title,
      body: opts.body ?? null,
      href: opts.href ?? null,
      meta: opts.meta ?? null,
    });
  } catch (error) {
    console.error(`createNotification(${opts.type}) failed:`, error);
  }
}

/** Notifies admins (ADMIN_EMAILS) on their own workspaces — for admin-only
 * alerts like a founding member joining (D4.2). */
export async function notifyAdmins(opts: {
  type: NotificationType;
  title: string;
  body?: string | null;
  href?: string | null;
}): Promise<void> {
  const emails = adminEmails();
  if (emails.length === 0) return;
  try {
    const db = getDb();
    const adminUsers = await db.query.users.findMany({
      where: inArray(users.email, emails),
      columns: { id: true },
    });
    if (adminUsers.length === 0) return;
    const adminWorkspaces = await db.query.workspaces.findMany({
      where: inArray(
        workspaces.ownerUserId,
        adminUsers.map((u) => u.id),
      ),
      columns: { id: true },
    });
    for (const ws of adminWorkspaces) {
      await createNotification({ workspaceId: ws.id, ...opts });
    }
  } catch (error) {
    console.error("notifyAdmins failed:", error);
  }
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function listRecentNotifications(workspaceId: string) {
  const since = new Date(Date.now() - THIRTY_DAYS_MS);
  return getDb()
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.workspaceId, workspaceId),
        gte(notifications.createdAt, since),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(30);
}

export async function unreadNotificationCount(
  workspaceId: string,
): Promise<number> {
  return getDb().$count(
    notifications,
    and(
      eq(notifications.workspaceId, workspaceId),
      isNull(notifications.readAt),
    ),
  );
}

export async function markAllNotificationsRead(
  workspaceId: string,
): Promise<void> {
  await getDb()
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.workspaceId, workspaceId),
        isNull(notifications.readAt),
      ),
    );
}
