import { NextResponse } from "next/server";
import { z } from "zod";
import { getOptionalWorkspace } from "@/lib/auth";
import {
  createVisitorConversation,
  findOrCreateWorkspaceConversation,
  listMessages,
} from "@/lib/chat";
import { limitByIp } from "../_shared";

const bodySchema = z.object({
  email: z.string().trim().email().max(320).optional(),
});

export async function POST(request: Request) {
  const session = await getOptionalWorkspace();

  let conversationId: string;
  if (session) {
    const conversation = await findOrCreateWorkspaceConversation(
      session.workspace.id,
    );
    conversationId = conversation.id;
  } else {
    // Public visitor: rate-limit and require an email so the founder can reply.
    const limit = await limitByIp("chat-start", {
      limit: 10,
      windowMs: 60 * 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    let parsed;
    try {
      parsed = bodySchema.safeParse(await request.json());
    } catch {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
    if (!parsed.success || !parsed.data.email) {
      return NextResponse.json({ error: "email_required" }, { status: 400 });
    }
    const conversation = await createVisitorConversation(parsed.data.email);
    conversationId = conversation.id;
  }

  const messages = await listMessages(conversationId);
  return NextResponse.json({ conversationId, messages });
}
