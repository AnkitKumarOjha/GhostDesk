"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { workspaces } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { hasStudioFeatures } from "@/lib/plan";
import { uploadWorkspaceLogo } from "@/lib/storage";

const accentSchema = z
  .union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/)])
  .transform((value) => (value === "" ? null : value.toLowerCase()));

export async function saveBrandingAction(formData: FormData) {
  const { workspace } = await requireWorkspace();

  // White-label is Studio/Founding only — enforced here, not just hidden in UI.
  if (!hasStudioFeatures(workspace.plan, workspace.founding)) {
    redirect("/app/settings?error=studio-only");
  }

  const accent = accentSchema.safeParse(formData.get("accentColor") ?? "");
  if (!accent.success) {
    redirect("/app/settings?error=bad-color");
  }

  let logoUrl = workspace.logoUrl;
  const file = formData.get("logo");
  if (file instanceof File && file.size > 0) {
    const result = await uploadWorkspaceLogo(workspace.id, file);
    if (result.error || !result.url) {
      redirect(
        `/app/settings?error=${encodeURIComponent(result.error ?? "upload-failed")}`,
      );
    }
    logoUrl = result.url;
  }
  if (formData.get("removeLogo") === "on") {
    logoUrl = null;
  }

  await getDb()
    .update(workspaces)
    .set({ accentColor: accent.data, logoUrl })
    .where(eq(workspaces.id, workspace.id));

  revalidatePath("/app/settings");
  redirect("/app/settings?saved=1");
}
