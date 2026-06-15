import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SubmitButton } from "@/components/submit-button";
import { sendPasswordReset } from "@/app/login/actions";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link."
      footer={
        <Link href="/login" className="font-medium text-teal hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p
          className="rounded-lg border border-teal/30 bg-teal/5 px-3 py-3 text-sm text-ink"
          role="status"
        >
          If that email has an account, a reset link is on its way. Check your
          inbox and spam.
        </p>
      ) : (
        <form action={sendPasswordReset} className="flex flex-col gap-4">
          {error === "invalid-email" && (
            <p className="text-sm text-red-700" role="alert">
              That doesn&apos;t look like a valid email address.
            </p>
          )}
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
              placeholder="you@studio.com"
              className="w-full rounded-lg border border-paper-line bg-white px-3 py-2.5 text-ink outline-none transition-colors focus:border-teal"
            />
          </div>
          <SubmitButton
            pendingLabel="Sending…"
            className="rounded-full bg-teal text-paper hover:bg-teal-dark"
          >
            Send reset link
          </SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
