"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const PLAN_LABEL: Record<string, string> = {
  solo: "Solo",
  studio: "Studio",
  founding: "Founding",
};

const POLL_MS = 1500;
const MAX_MS = 15000;

// "checking" → polling /api/billing/status; "active" → webhook landed, plan
// unlocked; "timeout" → still pending after ~15s (logged in); "anon" → not
// signed in (e.g. a landing-page purchase) so we can't confirm yet.
type Status = "checking" | "active" | "timeout" | "anon";

// Deterministic so server + client markup match (no hydration mismatch).
const CONFETTI = [
  { left: 8, delay: 0, color: "var(--color-teal)" },
  { left: 18, delay: 120, color: "#e6b450" },
  { left: 30, delay: 60, color: "var(--color-teal-dark)" },
  { left: 42, delay: 200, color: "#e6b450" },
  { left: 54, delay: 30, color: "var(--color-teal)" },
  { left: 66, delay: 150, color: "var(--color-teal-dark)" },
  { left: 78, delay: 90, color: "#e6b450" },
  { left: 90, delay: 220, color: "var(--color-teal)" },
  { left: 14, delay: 260, color: "var(--color-teal-dark)" },
  { left: 38, delay: 320, color: "var(--color-teal)" },
  { left: 62, delay: 300, color: "#e6b450" },
  { left: 84, delay: 360, color: "var(--color-teal-dark)" },
];

const STEPS = [
  {
    title: "Set up your first client's voice profile",
    body: "Paste ~10 of their best posts — GhostDesk learns the voice in seconds.",
  },
  {
    title: "Send your first approval link",
    body: "A no-login page your client approves from their phone in one tap.",
  },
  {
    title: "Invite your client",
    body: "Share the link, get the green light, and copy-paste to publish.",
  },
];

export function CheckoutSuccessClient({ plan }: { plan?: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const planLabel = plan ? PLAN_LABEL[plan] : undefined;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();

    async function tick() {
      try {
        const res = await fetch("/api/billing/status", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            authenticated: boolean;
            active: boolean;
          };
          if (cancelled) return;
          if (!data.authenticated) {
            setStatus("anon");
            return;
          }
          if (data.active) {
            setStatus("active");
            return;
          }
        }
      } catch {
        // transient — fall through to retry/timeout
      }
      if (cancelled) return;
      if (Date.now() - started >= MAX_MS) {
        setStatus("timeout");
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    }

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const heading =
    status === "active"
      ? `Welcome to GhostDesk${planLabel ? ` ${planLabel}` : ""} 🎉`
      : status === "checking"
        ? "Confirming your payment…"
        : "Payment received 🎉";

  const subtext =
    status === "active"
      ? "Your plan is active and everything's unlocked. Here's how to get your first win."
      : status === "checking"
        ? "Hang tight for a few seconds while we confirm with our payment provider — you don't need to do anything."
        : status === "anon"
          ? "Thank you! Sign in with the email you paid with and your account unlocks automatically."
          : "Your account will unlock within a minute. Refresh this page or head to your dashboard — nothing is lost.";

  return (
    <main className="marketing-root relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-paper px-5 py-16 text-ink">
      {status === "active" && (
        <div
          aria-hidden
          className="gd-confetti pointer-events-none absolute inset-x-0 top-0 mx-auto h-0 max-w-xl"
        >
          {CONFETTI.map((c, i) => (
            <span
              key={i}
              className="absolute block h-2 w-2 rounded-[2px]"
              style={{
                left: `${c.left}%`,
                backgroundColor: c.color,
                animationDelay: `${c.delay}ms`,
              }}
            />
          ))}
        </div>
      )}

      <div className="w-full max-w-xl rounded-3xl border border-paper-line bg-white/60 p-8 text-center shadow-[0_24px_70px_-32px_rgba(15,107,92,0.45)] sm:p-10">
        <CheckMark pending={status === "checking"} />

        <h1 className="mt-6 font-[family-name:var(--font-fraunces)] text-3xl font-semibold leading-tight sm:text-4xl">
          {heading}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">
          {subtext}
        </p>

        {status === "checking" && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1.5 text-sm font-medium text-teal">
            <span className="h-2 w-2 animate-ping rounded-full bg-teal" />
            Confirming your payment…
          </p>
        )}

        <ol className="mx-auto mt-8 grid gap-3 text-left">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="flex gap-3 rounded-2xl border border-paper-line bg-paper px-4 py-3"
            >
              <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-teal text-xs font-semibold text-paper">
                {i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold">{step.title}</span>
                <span className="block text-sm text-ink-soft">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-col items-center gap-3">
          {status === "anon" ? (
            <Link
              href="/login?next=/app"
              className="w-full rounded-full bg-teal px-5 py-3 text-center text-sm font-semibold text-paper transition-colors hover:bg-teal-dark sm:w-auto sm:px-8"
            >
              Sign in to unlock your account
            </Link>
          ) : (
            <Link
              href="/app"
              className="w-full rounded-full bg-teal px-5 py-3 text-center text-sm font-semibold text-paper transition-colors hover:bg-teal-dark sm:w-auto sm:px-8"
            >
              Go to your dashboard
            </Link>
          )}

          {(status === "timeout" || status === "anon") && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("gd:open-chat"))}
              className="text-sm font-medium text-teal underline-offset-2 hover:underline"
            >
              Need help? Chat with support
            </button>
          )}
        </div>

        <p className="mt-6 text-xs text-ink-soft">
          Your receipt arrives separately by email from our payment provider.
        </p>
      </div>
    </main>
  );
}

function CheckMark({ pending }: { pending: boolean }) {
  return (
    <div className="mx-auto flex h-20 w-20 items-center justify-center">
      <svg
        viewBox="0 0 52 52"
        className="h-20 w-20"
        role="img"
        aria-label={pending ? "Processing payment" : "Payment confirmed"}
      >
        <circle
          className={pending ? "" : "gd-check-ring"}
          cx="26"
          cy="26"
          r="24"
          fill="none"
          stroke="var(--color-teal)"
          strokeWidth="2.5"
          opacity={pending ? 0.3 : 1}
        />
        {pending ? (
          <circle
            cx="26"
            cy="26"
            r="16"
            fill="none"
            stroke="var(--color-teal)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="70 30"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 26 26"
              to="360 26 26"
              dur="0.9s"
              repeatCount="indefinite"
            />
          </circle>
        ) : (
          <path
            className="gd-check-path"
            d="M16 27 l7 7 l13 -15"
            fill="none"
            stroke="var(--color-teal)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
}
