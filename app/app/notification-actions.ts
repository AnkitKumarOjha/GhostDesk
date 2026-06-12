"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth";
import { markAllNotificationsRead } from "@/lib/notifications";

export async function markNotificationsReadAction() {
  const { workspace } = await requireWorkspace();
  await markAllNotificationsRead(workspace.id);
  revalidatePath("/app");
}
