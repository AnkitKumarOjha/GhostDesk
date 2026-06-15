import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client for privileged auth operations (generateLink
 * for branded confirmation/reset emails). Server-only — never import into a
 * client component. No session persistence.
 */
export function createSupabaseAdminClient() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for admin auth",
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
