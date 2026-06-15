import { NextResponse } from "next/server";
import { getConversation, listMessages, maybeAutoReply } from "@/lib/chat";
import { authorizeConversation, limitByIp } from "../_shared";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId");
  const since = searchParams.get("since");
  if (!conversationId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const conversation = await getConversation(conversationId);
  if (!conversation) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const access = await authorizeConversation(conversation);
  if (!access.ok) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  if (access.workspaceId === null) {
    const limit = await limitByIp("chat-poll", { limit: 120, windowMs: 60_000 });
    if (!limit.allowed) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
  }

  // Lazy 20s auto-reply — posted here so no background job is needed.
  await maybeAutoReply(conversationId);

  const messages = await listMessages(conversationId, since);
  return NextResponse.json({ messages, status: conversation.status });
}
