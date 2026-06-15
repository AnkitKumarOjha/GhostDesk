import Link from "next/link";
import type { Metadata } from "next";
import { AuthMethods } from "@/components/auth/auth-methods";
import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { OrDivider } from "@/components/auth/or-divider";

export const metadata: Metadata = { title: "Create your account" };

const errorMessages: Record<string, string> = {
  invalid: "Enter a valid email and a password of at least 8 characters.",
  exists:
    "That email already has an account. Sign in instead — or reset your password.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start drafting in your clients' voice in minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login"}
            className="font-medium text-teal hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      {error && errorMessages[error] && (
        <p className="mb-4 text-sm text-red-700" role="alert">
          {errorMessages[error]}
          {error === "exists" && (
            <>
              {" "}
              <Link href="/login" className="font-medium underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      )}

      <GoogleButton next={safeNext} />
      <OrDivider />
      <AuthMethods mode="signup" next={safeNext} />

      <p className="mt-6 text-xs text-ink-soft">
        By creating an account you agree to our{" "}
        <Link href="/legal/terms" className="underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthShell>
  );
}
