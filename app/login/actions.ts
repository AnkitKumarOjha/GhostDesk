"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { reconcileUnclaimedSubscriptions } from "@/lib/billing/reconcile";
import { renderEmail } from "@/lib/email-templates";
import { sendEmail } from "@/lib/email";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureUserAndWorkspace } from "@/lib/workspace";

const emailSchema = z.string().trim().email();
const passwordSchema = z.string().min(8, "Use at least 8 characters");

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

/** Only allow local, single-slash redirect targets (no open redirects). */
function safeNext(raw: FormDataEntryValue | null): string {
  const value = typeof raw === "string" ? raw : "";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/app";
}

function confirmUrl(next: string): string {
  return `${APP_URL}/auth/confirm?next=${encodeURIComponent(next)}`;
}

/**
 * OAuth landing route. Google sign-in must come back to /auth/callback (a route
 * handler that exchanges the code for a session) — NOT the site root, or the
 * `?code=` gets stranded on the landing page and is never exchanged. Absolute,
 * env-based URL so it's correct in production rather than localhost.
 */
function callbackUrl(next: string): string {
  return `${APP_URL}/auth/callback?next=${encodeURIComponent(next)}`;
}

function withNext(path: string, next: string): string {
  return next !== "/app" ? `${path}&next=${encodeURIComponent(next)}` : path;
}

/** Sends a branded auth email (confirmation / reset / magic link) via Resend. */
async function sendAuthEmail(
  email: string,
  variant: "confirm" | "reset" | "magic",
  actionLink: string,
) {
  const copy = {
    confirm: {
      subject: "Confirm your email · GhostDesk",
      heading: "Confirm your email",
      paragraph:
        "Welcome to GhostDesk! Confirm your email to finish creating your account.",
      label: "Confirm email",
    },
    reset: {
      subject: "Reset your password · GhostDesk",
      heading: "Reset your password",
      paragraph:
        "Click below to choose a new password. If you didn't request this, you can ignore this email.",
      label: "Reset password",
    },
    magic: {
      subject: "Your sign-in link · GhostDesk",
      heading: "Your sign-in link",
      paragraph: "Click below to sign in. This also confirms your email.",
      label: "Sign in",
    },
  }[variant];

  const { html, text } = renderEmail({
    heading: copy.heading,
    paragraphs: [copy.paragraph],
    button: { label: copy.label, url: actionLink },
    footnote: "This link expires in about an hour for your security.",
  });
  await sendEmail({
    to: email,
    // Auth emails are pre-workspace, so not subject to the per-workspace cap.
    workspaceId: null,
    kind: `auth_${variant}`,
    subject: copy.subject,
    text,
    html,
  });
}

// ── Magic link ─────────────────────────────────────────────────────────────

export async function sendMagicLink(formData: FormData) {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    redirect("/login?error=invalid-email");
  }
  const email = parsed.data;
  const next = safeNext(formData.get("next"));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: confirmUrl(next) },
  });
  if (error) {
    redirect(withNext("/login?error=send-failed", next));
  }
  redirect(withNext("/login?sent=1", next));
}

// ── Google OAuth ───────────────────────────────────────────────────────────

export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(next) },
  });
  if (error || !data?.url) {
    redirect(withNext("/login?error=google", next));
  }
  redirect(data.url);
}

// ── Email + password ───────────────────────────────────────────────────────

const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export async function signUpWithPassword(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect(withNext("/signup?error=invalid", next));
  }
  const { email, password } = parsed.data;

  // generateLink creates the (unconfirmed) user and returns a verification
  // link we email with our own branded layout.
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: { redirectTo: confirmUrl(next) },
  });

  if (error || !data?.properties?.action_link) {
    // Most common cause: the email already has an account.
    redirect(withNext("/signup?error=exists", next));
  }

  await sendAuthEmail(email, "confirm", data.properties.action_link);
  redirect(withNext(`/verify-email?email=${encodeURIComponent(email)}`, next));
}

export async function signInWithPassword(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect(withNext("/login?error=invalid", next));
  }
  const { email, password } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const unconfirmed = /confirm/i.test(error.message);
    redirect(
      withNext(
        unconfirmed
          ? `/login?error=unconfirmed&email=${encodeURIComponent(email)}`
          : "/login?error=bad-credentials",
        next,
      ),
    );
  }

  // Claim any purchase made logged-out with this email (D2). The callback
  // handles the magic-link/OAuth paths; password sign-in lands here instead.
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.email) {
      const { workspace } = await ensureUserAndWorkspace({
        id: user.id,
        email: user.email,
        name:
          typeof user.user_metadata?.name === "string"
            ? user.user_metadata.name
            : null,
      });
      await reconcileUnclaimedSubscriptions(user.email, workspace.id);
    }
  } catch (reconcileError) {
    console.error("post-login reconcile failed:", reconcileError);
  }

  redirect(next);
}

export async function resendVerification(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    redirect("/login?error=invalid-email");
  }
  const email = parsed.data;

  // A magic link both confirms the email and signs the user in.
  const admin = createSupabaseAdminClient();
  const { data } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: { redirectTo: confirmUrl(next) },
  });
  if (data?.properties?.action_link) {
    await sendAuthEmail(email, "magic", data.properties.action_link);
  }
  // Always report success — don't reveal whether the email exists.
  redirect(
    withNext(`/verify-email?email=${encodeURIComponent(email)}&resent=1`, next),
  );
}

// ── Password reset ─────────────────────────────────────────────────────────

export async function sendPasswordReset(formData: FormData) {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    redirect("/forgot-password?error=invalid-email");
  }
  const email = parsed.data;

  const admin = createSupabaseAdminClient();
  const { data } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: confirmUrl("/auth/reset") },
  });
  if (data?.properties?.action_link) {
    await sendAuthEmail(email, "reset", data.properties.action_link);
  }
  // Always report success — don't reveal whether the email exists.
  redirect("/forgot-password?sent=1");
}

export async function updatePassword(formData: FormData) {
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success) {
    redirect("/auth/reset?error=invalid");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?error=reset-expired");
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    redirect("/auth/reset?error=failed");
  }
  redirect("/app");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
