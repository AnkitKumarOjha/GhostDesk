"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { adminReply, markRead, setStatus } from "@/app/admin/chat/actions";

interface Msg {
  id: string;
  sender: "user" | "admin" | "system";
  body: string;
  createdAt: string;
}

/** Admin side of a conversation: live thread (polling) + reply box. */
export function AdminChatThread({
  conversationId,
  initialMessages,
  status,
}: {
  conversationId: string;
  initialMessages: Msg[];
  status: "open" | "closed";
}) {
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [reply, setReply] = useState("");
  const [pending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Opening a conversation marks its user messages read. The page remounts
  // this component per conversation (key=id), so initialMessages is fresh.
  useEffect(() => {
    void markRead(conversationId);
  }, [conversationId]);

  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/chat/messages?conversationId=${conversationId}`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { messages: Msg[] };
        setMessages(data.messages);
      } catch {
        // transient
      }
    };
    const id = setInterval(poll, 2500);
    return () => clearInterval(id);
  }, [conversationId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const body = reply.trim();
    if (!body) return;
    setReply("");
    const temp: Msg = {
      id: `temp-${Date.now()}`,
      sender: "admin",
      body,
      createdAt: new Date().toISOString(),
    };
    setMessages((m) => [...m, temp]);
    startTransition(async () => {
      await adminReply(conversationId, body);
    });
  }

  return (
    <div className="flex h-[32rem] flex-col rounded-lg border">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <span className="text-sm font-medium">
          {status === "closed" ? "Closed conversation" : "Conversation"}
        </span>
        <form
          action={async () => {
            await setStatus(conversationId, status === "open" ? "closed" : "open");
          }}
        >
          <button
            type="submit"
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {status === "open" ? "Close conversation" : "Reopen"}
          </button>
        </form>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.sender === "admin" ? "flex justify-end" : "flex justify-start"
            }
          >
            <span
              className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                m.sender === "admin"
                  ? "bg-primary text-primary-foreground"
                  : m.sender === "system"
                    ? "bg-muted text-muted-foreground italic"
                    : "bg-muted text-foreground"
              }`}
            >
              {m.body}
            </span>
          </div>
        ))}
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t p-3">
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(e);
            }
          }}
          rows={1}
          placeholder="Reply as the founder…"
          aria-label="Reply"
          className="max-h-32 min-h-9 flex-1 resize-none rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus:border-ring"
        />
        <button
          type="submit"
          disabled={!reply.trim() || pending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
