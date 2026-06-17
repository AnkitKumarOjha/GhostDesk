import Link from "next/link";
import { AuthMethods } from "@/components/auth/auth-methods";
import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { OrDivider } from "@/components/auth/or-divider";
import { resendVerification } from "./actions";

const errorMessages: Record<string, string> = {
  "invalid-email": "That doesn't look like a valid email address.",
  invalid: "Please check your email and password.",
  "send-failed": "Couldn't send the magic link. Please try again.",
  auth: "That link is invalid or has expired. Request a new one.",
  google: "Couldn't start Google sign-in. Please try again.",
  oauth: "Google sign-in didn't complete. Please try again.",
  "bad-credentials": "Wrong email or password. Try again or reset it.",
  "reset-expired": "Your reset link expired — request a new one below.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    sent?: string;
    error?: string;
    next?: string;
    email?: string;
  }>;
}) {
  const { sent, error, next, email } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your GhostDesk workspace."
      footer={
        <>
          New to GhostDesk?{" "}
          <Link
            href={safeNext ? `/signup?next=${encodeURIComponent(safeNext)}` : "/signup"}
            className="font-medium text-teal hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      {sent && (
        <p
          className="mb-4 rounded-lg border border-teal/30 bg-teal/5 px-3 py-2 text-sm text-ink"
          role="status"
        >
          Check your inbox — we sent you a sign-in link. It expires in about an
          hour.
        </p>
      )}

      {error === "unconfirmed" ? (
        <div
          className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-sm"
          role="alert"
        >
          <p className="font-medium text-ink">Confirm your email first</p>
          <p className="mt-1 text-ink-soft">
            We need to verify your address before you can sign in.
          </p>
          <form action={resendVerification} className="mt-2">
            {email && <input type="hidden" name="email" value={email} />}
            {safeNext && <input type="hidden" name="next" value={safeNext} />}
            <button
              type="submit"
              className="font-medium text-teal hover:underline"
            >
              Resend the confirmation link
            </button>
          </form>
        </div>
      ) : (
        error &&
        errorMessages[error] && (
          <p className="mb-4 text-sm text-red-700" role="alert">
            {errorMessages[error]}
          </p>
        )
      )}

      <GoogleButton next={safeNext} />
      <OrDivider />
      <AuthMethods mode="signin" next={safeNext} defaultEmail={email} />
    </AuthShell>
  );
}
