import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getConversation,
  notifyAdminsOfChatMessage,
  postUserMessage,
} from "@/lib/chat";
import { authorizeConversation, limitByIp } from "../_shared";

const bodySchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().trim().min(1).max(4000),
});

export async function POST(request: Request) {
  let parsed;
  try {
    parsed = bodySchema.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!parsed.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const conversation = await getConversation(parsed.data.conversationId);
  if (!conversation) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (conversation.status === "closed") {
    return NextResponse.json({ error: "closed" }, { status: 409 });
  }

  const access = await authorizeConversation(conversation);
  if (!access.ok) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Rate-limit the public (visitor) endpoint to prevent spam.
  if (access.workspaceId === null) {
    const limit = await limitByIp("chat-msg", { limit: 20, windowMs: 5 * 60_000 });
    if (!limit.allowed) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  }

  const message = await postUserMessage(
    conversation.id,
    parsed.data.body,
    access.workspaceId,
  );
  await notifyAdminsOfChatMessage(conversation, parsed.data.body);

  return NextResponse.json({ message });
}
