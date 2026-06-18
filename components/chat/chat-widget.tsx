"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";

type Sender = "user" | "admin" | "system";
interface Msg {
  id: string;
  sender: Sender;
  body: string;
  createdAt: string;
}

const CID_KEY = "gd_chat_cid_v1";
const SEEN_KEY = "gd_chat_seen_v1";
const OPEN_POLL_MS = 2500;
const CLOSED_POLL_MS = 15000;

function storedCid(variant: "app" | "public"): string | null {
  if (variant !== "public" || typeof window === "undefined") return null;
  return localStorage.getItem(CID_KEY);
}

/**
 * Support chat launcher + panel. variant "public" (logged-out landing /
 * approval) captures an email before the first message; "app" ties to the
 * signed-in workspace. Live updates via short polling (chat tables are
 * server-only, so browser realtime can't read them — see DECISIONS).
 */
export function ChatWidget({ variant }: { variant: "app" | "public" }) {
  const [open, setOpen] = useState(false);
  const [cid, setCid] = useState<string | null>(() => storedCid(variant));
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [email, setEmail] = useState("");
  const [needsEmail, setNeedsEmail] = useState(
    () => variant === "public" && !storedCid(variant),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Unread = non-user messages newer than the last time the panel was open.
  // Derived (no state-in-effect); recomputes as messages/open change.
  const unread = useMemo(() => {
    if (open || typeof window === "undefined") return 0;
    const seen = Number(localStorage.getItem(SEEN_KEY) ?? 0);
    return messages.filter(
      (m) => m.sender !== "user" && new Date(m.createdAt).getTime() > seen,
    ).length;
  }, [messages, open]);

  const startConversation = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/chat/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(variant === "public" ? { email } : {}),
      });
      if (!res.ok) {
        setError(
          res.status === 429
            ? "Too many attempts — please wait a minute."
            : "Couldn't start the chat. Try again.",
        );
        return;
      }
      const data = (await res.json()) as {
        conversationId: string;
        messages: Msg[];
      };
      setCid(data.conversationId);
      setMessages(data.messages);
      setNeedsEmail(false);
      if (variant === "public") {
        localStorage.setItem(CID_KEY, data.conversationId);
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }, [variant, email]);

  const poll = useCallback(async (conversationId: string, markSeen: boolean) => {
    try {
      const res = await fetch(
        `/api/chat/messages?conversationId=${conversationId}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = (await res.json()) as { messages: Msg[] };
      setMessages(data.messages);
      if (markSeen && typeof window !== "undefined") {
        localStorage.setItem(SEEN_KEY, String(Date.now()));
      }
    } catch {
      // transient — next tick retries
    }
  }, []);

  // Poll while open (fast, marks seen) or in the background when closed.
  useEffect(() => {
    if (!cid) return;
    const interval = open ? OPEN_POLL_MS : CLOSED_POLL_MS;
    const tick = () => void poll(cid, open);
    tick();
    const id = setInterval(tick, interval);
    return () => clearInterval(id);
  }, [cid, open, poll]);

  // Auto-scroll to the newest message while open.
  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  // Let other pages (e.g. /checkout/success) open the panel via a global event.
  useEffect(() => {
    function openFromEvent() {
      if (typeof window !== "undefined") {
        localStorage.setItem(SEEN_KEY, String(Date.now()));
      }
      setOpen(true);
      if (!cid && variant === "app") void startConversation();
    }
    window.addEventListener("gd:open-chat", openFromEvent);
    return () => window.removeEventListener("gd:open-chat", openFromEvent);
  }, [cid, variant, startConversation]);

  async function handleOpen() {
    if (typeof window !== "undefined") {
      localStorage.setItem(SEEN_KEY, String(Date.now()));
    }
    setOpen(true);
    if (!cid && variant === "app") await startConversation();
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/.+@.+\..+/.test(email)) {
      setError("Enter a valid email so we can reply.");
      return;
    }
    await startConversation();
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const body = input.trim();
    if (!body || !cid || busy) return;
    setInput("");
    setError(null);
    const temp: Msg = {
      id: `temp-${Date.now()}`,
      sender: "user",
      body,
      createdAt: new Date().toISOString(),
    };
    setMessages((m) => [...m, temp]);
    try {
      const res = await fetch("/api/chat/message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ conversationId: cid, body }),
      });
      if (!res.ok) {
        setError(
          res.status === 429
            ? "Too many messages — please wait a moment."
            : "Couldn't send. Try again.",
        );
        setMessages((m) => m.filter((x) => x.id !== temp.id));
        setInput(body);
        return;
      }
      await poll(cid, true);
    } catch {
      setError("Network error. Try again.");
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setInput(body);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Open support chat"
          className="fixed bottom-4 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <MessageCircle className="size-6" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Support chat"
          className="fixed bottom-4 right-4 z-50 flex h-[28rem] max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between bg-teal px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Chat with the founder</p>
              <p className="text-[11px] text-white/80">Usually replies fast</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimize chat"
              className="rounded p-1 hover:bg-white/15"
            >
              <X className="size-5" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
            {messages.length === 0 && !needsEmail && (
              <p className="py-6 text-center text-sm text-zinc-400">Loading…</p>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.sender === "user" ? "flex justify-end" : "flex justify-start"
                }
              >
                <span
                  className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                    m.sender === "user"
                      ? "bg-teal text-white"
                      : "bg-zinc-100 text-zinc-800"
                  }`}
                >
                  {m.body}
                </span>
              </div>
            ))}
          </div>

          {error && (
            <p className="px-3 pb-1 text-xs text-red-600" role="alert">
              {error}
            </p>
          )}

          {needsEmail ? (
            <form onSubmit={handleEmailSubmit} className="border-t p-3">
              <label htmlFor="chat-email" className="text-xs text-zinc-500">
                Your email (so we can reply)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="chat-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-teal"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-teal px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  Start
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleSend}
              className="flex items-end gap-2 border-t p-3"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend(e);
                  }
                }}
                rows={1}
                placeholder="Type a message…"
                aria-label="Message"
                className="max-h-24 min-h-9 flex-1 resize-none rounded-lg border border-zinc-200 px-3 py-2 text-sm outline-none focus:border-teal"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={!input.trim() || !cid}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal text-white disabled:opacity-50"
              >
                <Send className="size-4" />
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
