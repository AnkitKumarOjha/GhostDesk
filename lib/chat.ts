// Live support chat (Task 3). Server-side data ops; all access goes through
// the table-owner connection (chat tables are server-only / RLS-deny).
import { and, asc, count, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { chatConversations, chatMessages } from "@/db/schema";
import { adminEmails } from "@/lib/admin";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { notifyAdmins } from "@/lib/notifications";

export const WELCOME_MESSAGE =
  "Hi! Ask me anything about GhostDesk — a real human (me, the founder) will reply.";

export const AUTO_REPLY_MESSAGE =
  "I'm not online right this second — but I personally read every message. Leave your question and your email and I'll get back to you fast. Meanwhile, feel free to add any detail about what you're trying to do.";

export const AUTO_REPLY_DELAY_MS = 20_000;
const ADMIN_NOTIFY_THROTTLE_MS = 5 * 60_000;
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export type ChatConversation = typeof chatConversations.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;

async function insertMessage(
  conversationId: string,
  sender: "user" | "admin" | "system",
  body: string,
): Promise<ChatMessage> {
  const db = getDb();
  const [message] = await db
    .insert(chatMessages)
    .values({ conversationId, sender, body })
    .returning();
  await db
    .update(chatConversations)
    .set({ lastMessageAt: new Date() })
    .where(eq(chatConversations.id, conversationId));
  return message;
}

/** Logged-in users get one open conversation per workspace (welcome seeded). */
export async function findOrCreateWorkspaceConversation(
  workspaceId: string,
): Promise<ChatConversation> {
  const db = getDb();
  const existing = await db.query.chatConversations.findFirst({
    where: and(
      eq(chatConversations.workspaceId, workspaceId),
      eq(chatConversations.status, "open"),
    ),
    orderBy: [desc(chatConversations.lastMessageAt)],
  });
  if (existing) return existing;

  const [conversation] = await db
    .insert(chatConversations)
    .values({ workspaceId })
    .returning();
  await insertMessage(conversation.id, "system", WELCOME_MESSAGE);
  await logEvent("chat_started", {
    workspaceId,
    meta: { conversation_id: conversation.id, context: "app" },
  });
  return conversation;
}

/** Logged-out visitors: a conversation keyed by id + captured email. */
export async function createVisitorConversation(
  visitorEmail: string,
): Promise<ChatConversation> {
  const db = getDb();
  const [conversation] = await db
    .insert(chatConversations)
    .values({ visitorEmail })
    .returning();
  await insertMessage(conversation.id, "system", WELCOME_MESSAGE);
  await logEvent("chat_started", {
    workspaceId: null,
    meta: { conversation_id: conversation.id, context: "public" },
  });
  return conversation;
}

export async function getConversation(
  id: string,
): Promise<ChatConversation | null> {
  return (
    (await getDb().query.chatConversations.findFirst({
      where: eq(chatConversations.id, id),
    })) ?? null
  );
}

export async function listMessages(
  conversationId: string,
  sinceIso?: string | null,
): Promise<ChatMessage[]> {
  const db = getDb();
  const since = sinceIso ? new Date(sinceIso) : null;
  const where =
    since && !Number.isNaN(since.getTime())
      ? and(
          eq(chatMessages.conversationId, conversationId),
          gt(chatMessages.createdAt, since),
        )
      : eq(chatMessages.conversationId, conversationId);
  return db
    .select()
    .from(chatMessages)
    .where(where)
    .orderBy(asc(chatMessages.createdAt));
}

export async function postUserMessage(
  conversationId: string,
  body: string,
  workspaceId: string | null,
): Promise<ChatMessage> {
  const message = await insertMessage(conversationId, "user", body);
  await logEvent("chat_message_sent", {
    workspaceId,
    meta: { conversation_id: conversationId, sender: "user" },
  });
  return message;
}

/**
 * Posts the one-time 20s auto-reply if the latest user message is still
 * unanswered (no admin or system message after it) and old enough. Returns the
 * inserted message or null. Called lazily from the poll endpoint, so no
 * background job is needed.
 */
/**
 * Pure decision for the 20s auto-reply (unit-tested): fire once the latest
 * user message is unanswered (no admin/system message after it) and at least
 * AUTO_REPLY_DELAY_MS old. The "response after" check guarantees exactly one
 * auto-reply per unanswered user message.
 */
export function shouldAutoReply(
  messages: { sender: "user" | "admin" | "system"; createdAt: Date }[],
  now: Date = new Date(),
): boolean {
  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].sender === "user") {
      lastUserIndex = i;
      break;
    }
  }
  if (lastUserIndex === -1) return false;

  const hasResponseAfter = messages
    .slice(lastUserIndex + 1)
    .some((m) => m.sender === "admin" || m.sender === "system");
  if (hasResponseAfter) return false;

  const age = now.getTime() - messages[lastUserIndex].createdAt.getTime();
  return age >= AUTO_REPLY_DELAY_MS;
}

export async function maybeAutoReply(
  conversationId: string,
  now: Date = new Date(),
): Promise<ChatMessage | null> {
  const messages = await listMessages(conversationId);
  if (!shouldAutoReply(messages, now)) return null;
  return insertMessage(conversationId, "system", AUTO_REPLY_MESSAGE);
}

/**
 * Emails ADMIN_EMAILS + rings the admin bell on a new user message, throttled
 * to once per conversation per 5 minutes (so a burst doesn't spam). Free —
 * reuses the existing Resend + notifications setup.
 */
export async function notifyAdminsOfChatMessage(
  conversation: ChatConversation,
  body: string,
): Promise<void> {
  const last = conversation.adminNotifiedAt?.getTime() ?? 0;
  if (Date.now() - last < ADMIN_NOTIFY_THROTTLE_MS) return;

  await getDb()
    .update(chatConversations)
    .set({ adminNotifiedAt: new Date() })
    .where(eq(chatConversations.id, conversation.id));

  const who = conversation.visitorEmail
    ? `Visitor (${conversation.visitorEmail})`
    : "A workspace user";
  const url = `${APP_URL}/admin/chat?c=${conversation.id}`;

  await notifyAdmins({
    type: "chat_message",
    title: "New support message",
    body: body.slice(0, 140),
    href: "/admin/chat",
  });

  const admins = adminEmails();
  if (admins.length > 0) {
    const { html, text } = renderEmail({
      heading: "New support message",
      paragraphs: [`${who} sent you a message:`, `“${body.slice(0, 500)}”`],
      button: { label: "Open the chat inbox", url },
    });
    await sendEmail({
      to: admins[0],
      // Founder alert, not workspace-scoped → exempt from the per-workspace cap.
      workspaceId: null,
      kind: "chat_admin_alert",
      subject: "New support message · GhostDesk",
      text,
      html,
    });
  }
}

// ── Admin inbox ──────────────────────────────────────────────────────────────

export interface AdminConversationRow {
  conversation: ChatConversation;
  unread: number;
  lastMessage: string | null;
}

export async function listConversationsForAdmin(): Promise<
  AdminConversationRow[]
> {
  const db = getDb();
  const conversations = await db
    .select()
    .from(chatConversations)
    .orderBy(desc(chatConversations.lastMessageAt))
    .limit(100);

  if (conversations.length === 0) return [];

  const unreadRows = await db
    .select({
      conversationId: chatMessages.conversationId,
      unread: count(),
    })
    .from(chatMessages)
    .where(
      and(eq(chatMessages.sender, "user"), eq(chatMessages.readByAdmin, false)),
    )
    .groupBy(chatMessages.conversationId);
  const unreadByConv = new Map(
    unreadRows.map((r) => [r.conversationId, Number(r.unread)]),
  );

  // Latest message body per conversation for the list preview.
  const latest = await db
    .select({
      conversationId: chatMessages.conversationId,
      body: chatMessages.body,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .orderBy(desc(chatMessages.createdAt));
  const lastByConv = new Map<string, string>();
  for (const m of latest) {
    if (!lastByConv.has(m.conversationId)) lastByConv.set(m.conversationId, m.body);
  }

  return conversations.map((conversation) => ({
    conversation,
    unread: unreadByConv.get(conversation.id) ?? 0,
    lastMessage: lastByConv.get(conversation.id) ?? null,
  }));
}

export async function totalUnreadForAdmin(): Promise<number> {
  const [row] = await getDb()
    .select({ unread: count() })
    .from(chatMessages)
    .where(
      and(eq(chatMessages.sender, "user"), eq(chatMessages.readByAdmin, false)),
    );
  return Number(row?.unread ?? 0);
}

export async function postAdminMessage(
  conversationId: string,
  body: string,
): Promise<ChatMessage> {
  const message = await insertMessage(conversationId, "admin", body);
  const conversation = await getConversation(conversationId);
  await logEvent("chat_admin_replied", {
    workspaceId: conversation?.workspaceId ?? null,
    meta: { conversation_id: conversationId },
  });
  return message;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await getDb()
    .update(chatMessages)
    .set({ readByAdmin: true })
    .where(
      and(
        eq(chatMessages.conversationId, conversationId),
        eq(chatMessages.sender, "user"),
        eq(chatMessages.readByAdmin, false),
      ),
    );
}

export async function setConversationStatus(
  conversationId: string,
  status: "open" | "closed",
): Promise<void> {
  await getDb()
    .update(chatConversations)
    .set({ status })
    .where(eq(chatConversations.id, conversationId));
}
