"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  submitLeadAction,
  type LeadFormState,
} from "@/app/(marketing)/lead-actions";

const initialState: LeadFormState = { status: "idle" };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      data-cta="lead-submit"
      className="rounded-full bg-teal px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-teal-dark disabled:opacity-60"
    >
      {pending ? "Sending…" : "Get my sample post"}
    </button>
  );
}

export function LeadForm() {
  const [state, formAction] = useActionState(submitLeadAction, initialState);

  if (state.status === "success") {
    return (
      <div className="rounded-2xl border border-teal/30 bg-paper p-6">
        <p className="font-[family-name:var(--font-fraunces)] text-xl font-semibold text-teal">
          Thank you — check your inbox soon.
        </p>
        <p className="mt-2 text-[15px] text-ink-soft">{state.message}</p>
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3 rounded-2xl border border-paper-line bg-paper p-6"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Your name</span>
          <input
            name="name"
            required
            maxLength={200}
            autoComplete="name"
            className="rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none focus:border-teal"
            placeholder="Jordan Wells"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Email</span>
          <input
            name="email"
            type="email"
            required
            maxLength={320}
            autoComplete="email"
            className="rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none focus:border-teal"
            placeholder="you@studio.com"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">
          A client&apos;s LinkedIn profile{" "}
          <span className="font-normal text-ink-soft">(optional)</span>
        </span>
        <input
          name="linkedinUrl"
          type="url"
          maxLength={500}
          className="rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none focus:border-teal"
          placeholder="https://www.linkedin.com/in/…"
        />
      </label>
      {state.status === "error" && (
        <p className="text-sm text-red-700" role="alert">
          {state.message}
        </p>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton />
        <span className="text-xs text-ink-soft">
          No spam. We write you one real sample.
        </span>
      </div>
    </form>
  );
}
