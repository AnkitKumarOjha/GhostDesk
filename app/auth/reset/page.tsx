import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  // The recovery link establishes a session via /auth/confirm before landing
  // here; without it there's nothing to reset.
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?error=reset-expired");
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Pick something you'll remember — at least 8 characters."
    >
      {error && (
        <p className="mb-4 text-sm text-red-700" role="alert">
          {error === "invalid"
            ? "Use at least 8 characters."
            : "Couldn't update your password. Try the reset link again."}
        </p>
      )}
      <ResetPasswordForm />
    </AuthShell>
  );
}
