"use server";

import { revalidatePath } from "next/cache";
import {
  markConversationRead,
  postAdminMessage,
  setConversationStatus,
} from "@/lib/chat";
import { requireAdmin } from "../actions";

export async function adminReply(conversationId: string, body: string) {
  await requireAdmin();
  const trimmed = body.trim().slice(0, 4000);
  if (!trimmed) return { ok: false };
  await postAdminMessage(conversationId, trimmed);
  revalidatePath("/admin/chat");
  return { ok: true };
}

export async function markRead(conversationId: string) {
  await requireAdmin();
  await markConversationRead(conversationId);
  revalidatePath("/admin/chat");
}

export async function setStatus(
  conversationId: string,
  status: "open" | "closed",
) {
  await requireAdmin();
  await setConversationStatus(conversationId, status);
  revalidatePath("/admin/chat");
}
