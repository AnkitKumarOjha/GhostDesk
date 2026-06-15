"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { updatePassword } from "@/app/login/actions";
import { Spinner } from "@/components/ui/spinner";

const fieldClass =
  "w-full rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none transition-colors focus:border-teal";

function SaveButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="flex w-full items-center justify-center gap-2 rounded-full bg-teal px-4 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-teal-dark disabled:opacity-60"
    >
      {pending && <Spinner />}
      {pending ? "Saving…" : "Set new password"}
    </button>
  );
}

export function ResetPasswordForm() {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const tooShort = pw.length > 0 && pw.length < 8;
  const mismatch = confirm.length > 0 && confirm !== pw;
  const disabled = pw.length < 8 || confirm !== pw;

  return (
    <form action={updatePassword} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="At least 8 characters"
          className={fieldClass}
        />
        {tooShort && (
          <span className="text-xs text-red-700">
            Use at least 8 characters.
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="confirm" className="text-sm font-medium">
          Confirm password
        </label>
        <input
          id="confirm"
          type="password"
          required
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Re-enter your password"
          className={fieldClass}
          aria-invalid={mismatch}
        />
        {mismatch && (
          <span className="text-xs text-red-700">Passwords don&apos;t match.</span>
        )}
      </div>
      <SaveButton disabled={disabled} />
    </form>
  );
}
