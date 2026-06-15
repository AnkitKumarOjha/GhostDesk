import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { isAdminEmail } from "@/lib/admin";
import { getOptionalWorkspace } from "@/lib/auth";
import type { ChatConversation } from "@/lib/chat";
import { rateLimit, type RateLimitResult } from "@/lib/rate-limit";

export async function clientIpKey(): Promise<string> {
  const store = await headers();
  const ip = store.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

export async function limitByIp(
  prefix: string,
  opts: { limit: number; windowMs: number },
): Promise<RateLimitResult> {
  return rateLimit(`${prefix}:${await clientIpKey()}`, opts);
}

/**
 * A workspace-scoped conversation is only accessible to its owner's session;
 * a visitor conversation (workspaceId null) is gated by the unguessable
 * conversation id alone (the bearer). Returns the resolved workspaceId or
 * undefined when access is denied.
 */
export async function authorizeConversation(
  conversation: ChatConversation,
): Promise<{ ok: boolean; workspaceId: string | null }> {
  if (conversation.workspaceId === null) {
    return { ok: true, workspaceId: null };
  }
  const session = await getOptionalWorkspace();
  const ok =
    session?.workspace.id === conversation.workspaceId ||
    isAdminEmail(session?.user.email);
  return { ok, workspaceId: conversation.workspaceId };
}
