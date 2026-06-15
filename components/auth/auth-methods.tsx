"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import {
  sendMagicLink,
  signInWithPassword,
  signUpWithPassword,
} from "@/app/login/actions";
import { Spinner } from "@/components/ui/spinner";

const fieldClass =
  "w-full rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none transition-colors focus:border-teal";

function PrimaryButton({
  children,
  pendingLabel,
}: {
  children: React.ReactNode;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex w-full items-center justify-center gap-2 rounded-full bg-teal px-4 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-teal-dark disabled:opacity-60"
    >
      {pending && <Spinner />}
      {pending ? pendingLabel : children}
    </button>
  );
}

function EmailField({ defaultValue }: { defaultValue?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={defaultValue}
        placeholder="you@studio.com"
        className={fieldClass}
      />
    </div>
  );
}

// Lightweight client-side strength meter (server still enforces min 8).
function strengthOf(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  const label = ["Too short", "Weak", "Okay", "Good", "Strong"][score] ?? "Weak";
  return { score, label };
}

function PasswordField({
  autoComplete,
  withStrength,
}: {
  autoComplete: "current-password" | "new-password";
  withStrength?: boolean;
}) {
  const [pw, setPw] = useState("");
  const { score, label } = strengthOf(pw);
  const colors = ["bg-paper-line", "bg-red-400", "bg-amber-400", "bg-teal", "bg-teal"];

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="password" className="text-sm font-medium">
        Password
      </label>
      <input
        id="password"
        name="password"
        type="password"
        required
        minLength={8}
        autoComplete={autoComplete}
        placeholder={withStrength ? "At least 8 characters" : "Your password"}
        className={fieldClass}
        onChange={withStrength ? (e) => setPw(e.target.value) : undefined}
        aria-describedby={withStrength ? "pw-strength" : undefined}
      />
      {withStrength && pw.length > 0 && (
        <div id="pw-strength" className="flex items-center gap-2">
          <span className="flex flex-1 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full ${i <= score ? colors[score] : "bg-paper-line"}`}
              />
            ))}
          </span>
          <span className="w-12 text-right text-xs text-ink-soft">{label}</span>
        </div>
      )}
    </div>
  );
}

function HiddenNext({ next }: { next?: string }) {
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

export function AuthMethods({
  mode,
  next,
  defaultEmail,
}: {
  mode: "signin" | "signup";
  next?: string;
  defaultEmail?: string;
}) {
  const [tab, setTab] = useState<"password" | "magic">("password");

  if (mode === "signup") {
    return (
      <form action={signUpWithPassword} className="flex flex-col gap-4">
        <HiddenNext next={next} />
        <EmailField defaultValue={defaultEmail} />
        <PasswordField autoComplete="new-password" withStrength />
        <PrimaryButton pendingLabel="Creating account…">
          Create account
        </PrimaryButton>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex gap-1 rounded-full border border-paper-line p-1 text-sm"
        role="tablist"
        aria-label="Sign-in method"
      >
        {(["password", "magic"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full px-3 py-1.5 transition-colors ${
              tab === t ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            {t === "password" ? "Password" : "Magic link"}
          </button>
        ))}
      </div>

      {tab === "password" ? (
        <form action={signInWithPassword} className="flex flex-col gap-4">
          <HiddenNext next={next} />
          <EmailField defaultValue={defaultEmail} />
          <PasswordField autoComplete="current-password" />
          <div className="-mt-1 text-right">
            <Link
              href="/forgot-password"
              className="text-sm text-teal hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PrimaryButton pendingLabel="Signing in…">Sign in</PrimaryButton>
        </form>
      ) : (
        <form action={sendMagicLink} className="flex flex-col gap-4">
          <HiddenNext next={next} />
          <EmailField defaultValue={defaultEmail} />
          <PrimaryButton pendingLabel="Sending…">
            Email me a magic link
          </PrimaryButton>
        </form>
      )}
    </div>
  );
}
