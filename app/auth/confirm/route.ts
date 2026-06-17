import { type NextRequest } from "next/server";
import { handleAuthCallback } from "@/lib/auth-callback";

// Email-link callback (magic link / signup confirm / password recovery). Shares
// the same handler as /auth/callback: verifies the token_hash (or exchanges a
// code), bootstraps the workspace, and redirects to `next`.
export async function GET(request: NextRequest) {
  return handleAuthCallback(request);
}
