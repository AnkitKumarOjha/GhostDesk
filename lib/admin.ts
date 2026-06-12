// ADMIN_EMAILS gate (SPEC §4.16): comma-separated allowlist in env.

export function adminEmails(
  env: Record<string, string | undefined> = process.env,
): string[] {
  return (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function isAdminEmail(
  email: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!email) return false;
  return adminEmails(env)
    .map((entry) => entry.toLowerCase())
    .includes(email.trim().toLowerCase());
}
