"use server";

import { createClient } from "@supabase/supabase-js";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { clients, workspaces } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { hasStudioFeatures } from "@/lib/plan";
import { uploadWorkspaceLogo } from "@/lib/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteWorkspaceData } from "@/lib/workspace-data";

const accentSchema = z
  .union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/)])
  .transform((value) => (value === "" ? null : value.toLowerCase()));

export async function updateWorkspaceNameAction(formData: FormData) {
  const { workspace } = await requireWorkspace();

  const parsed = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .safeParse(formData.get("name"));
  if (!parsed.success) {
    redirect("/app/settings?error=bad-name");
  }

  await getDb()
    .update(workspaces)
    .set({ name: parsed.data })
    .where(eq(workspaces.id, workspace.id));

  revalidatePath("/app/settings");
  redirect("/app/settings?saved=1");
}

/** Per-client nudge toggle lives in settings too (SPEC §4.17). */
export async function toggleClientNudgesAction(clientId: string) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
  });
  if (client) {
    await db
      .update(clients)
      .set({ nudgesEnabled: !client.nudgesEnabled })
      .where(eq(clients.id, clientId));
  }

  revalidatePath("/app/settings");
  redirect("/app/settings");
}

export async function deleteAccountAction(formData: FormData) {
  const { user, workspace } = await requireWorkspace();

  if (formData.get("confirm") !== "on") {
    redirect("/app/settings?error=confirm-delete");
  }

  // churn_reason (SPEC §4.16) — logged without a workspace id since the
  // workspace is about to disappear.
  const reason = String(formData.get("churnReason") ?? "").trim();
  await logEvent("churn_reason", {
    workspaceId: null,
    meta: { text: reason || null, workspace_name: workspace.name },
  });

  await deleteWorkspaceData(workspace.id, user.id);

  // Remove the Supabase auth user (service role), then end the session.
  try {
    await createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } },
    ).auth.admin.deleteUser(user.id);
  } catch (error) {
    console.error("auth user deletion failed (data already removed):", error);
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  redirect("/login?deleted=1");
}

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
