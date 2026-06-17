import { type NextRequest } from "next/server";
import { handleAuthCallback } from "@/lib/auth-callback";

// OAuth/PKCE callback (Google sign-in lands here): exchanges the `code` for a
// session, bootstraps the workspace, and redirects to /app — so the code never
// gets stranded in the URL on the landing page.
export async function GET(request: NextRequest) {
  return handleAuthCallback(request);
}
