import Link from "next/link";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { resendVerification } from "@/app/login/actions";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; resent?: string; next?: string }>;
}) {
  const { email, resent, next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <AuthShell
      title="Check your inbox"
      subtitle={
        email
          ? `We sent a confirmation link to ${email}. Click it to finish setting up your account.`
          : "We sent you a confirmation link. Click it to finish setting up your account."
      }
      footer={
        <Link href="/login" className="font-medium text-teal hover:underline">
          Back to sign in
        </Link>
      }
    >
      {resent && (
        <p
          className="mb-4 rounded-lg border border-teal/30 bg-teal/5 px-3 py-2 text-sm text-ink"
          role="status"
        >
          Sent again — check your inbox (and spam).
        </p>
      )}
      <p className="text-sm text-ink-soft">
        Didn&apos;t get it? Check spam, or resend below.
      </p>
      <form action={resendVerification} className="mt-4">
        {email && <input type="hidden" name="email" value={email} />}
        {safeNext && <input type="hidden" name="next" value={safeNext} />}
        <button
          type="submit"
          className="rounded-full border border-ink/15 px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-ink/[0.03] disabled:opacity-60"
        >
          Resend confirmation link
        </button>
      </form>
    </AuthShell>
  );
}
