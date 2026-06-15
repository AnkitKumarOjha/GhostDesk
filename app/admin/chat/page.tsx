import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AdminChatThread } from "@/components/admin/admin-chat-thread";
import {
  getConversation,
  listConversationsForAdmin,
  listMessages,
} from "@/lib/chat";
import { requireAdmin } from "../actions";

export const metadata = { robots: { index: false, follow: false } };

function ago(date: Date): string {
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.round(hrs / 24)}d`;
}

export default async function AdminChatPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  await requireAdmin();
  const { c } = await searchParams;

  const conversations = await listConversationsForAdmin();
  const selected = c ? await getConversation(c) : null;
  const messages = selected
    ? (await listMessages(selected.id)).map((m) => ({
        id: m.id,
        sender: m.sender,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      }))
    : [];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Support chat</h1>
        <Link href="/admin" className="text-sm text-muted-foreground hover:underline">
          ← Back to admin
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-[20rem_1fr]">
        <aside className="flex max-h-[34rem] flex-col gap-1 overflow-y-auto rounded-lg border p-2">
          {conversations.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No conversations yet.
            </p>
          ) : (
            conversations.map(({ conversation, unread, lastMessage }) => (
              <Link
                key={conversation.id}
                href={`/admin/chat?c=${conversation.id}`}
                className={`flex flex-col gap-0.5 rounded-md p-2.5 text-sm transition-colors hover:bg-muted/60 ${
                  selected?.id === conversation.id ? "bg-muted" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {conversation.visitorEmail ?? "Workspace user"}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {ago(conversation.lastMessageAt)}
                    {unread > 0 && (
                      <Badge variant="destructive" className="px-1.5">
                        {unread}
                      </Badge>
                    )}
                  </span>
                </div>
                {lastMessage && (
                  <span className="truncate text-xs text-muted-foreground">
                    {lastMessage}
                  </span>
                )}
                {conversation.status === "closed" && (
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    closed
                  </span>
                )}
              </Link>
            ))
          )}
        </aside>

        <section>
          {selected ? (
            <AdminChatThread
              key={selected.id}
              conversationId={selected.id}
              initialMessages={messages}
              status={selected.status}
            />
          ) : (
            <div className="flex h-[32rem] items-center justify-center rounded-lg border text-sm text-muted-foreground">
              Select a conversation to reply.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
