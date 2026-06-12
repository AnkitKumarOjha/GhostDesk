// Workspace logo upload to Supabase storage (SPEC §4.14 branding). The only
// storage client in the app; uses the service role server-side only.
import { createClient } from "@supabase/supabase-js";

const LOGO_BUCKET = "branding";
const MAX_LOGO_BYTES = 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

function adminStorage() {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  ).storage;
}

export async function uploadWorkspaceLogo(
  workspaceId: string,
  file: File,
): Promise<{ url?: string; error?: string }> {
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) return { error: "Use a PNG, JPEG, WebP, or SVG image." };
  if (file.size === 0) return { error: "That file is empty." };
  if (file.size > MAX_LOGO_BYTES) return { error: "Logo must be under 1 MB." };

  const storage = adminStorage();
  const path = `${workspaceId}/logo-${Date.now()}.${ext}`;
  const upload = () =>
    storage.from(LOGO_BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: true,
    });

  let { error } = await upload();
  if (error && /bucket.*not.*found/i.test(error.message)) {
    // First upload ever: create the public bucket, then retry once.
    await storage.createBucket(LOGO_BUCKET, { public: true });
    ({ error } = await upload());
  }
  if (error) {
    console.error("logo upload failed:", error.message);
    return { error: "Upload failed — check Supabase storage configuration." };
  }

  return { url: storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl };
}
