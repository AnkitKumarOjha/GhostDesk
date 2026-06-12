"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  approvals,
  clients,
  postComments,
  posts,
  users,
  workspaces,
} from "@/db/schema";
import { markLinkDecided, verifyApprovalToken } from "@/lib/approval-tokens";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { transitionPostStatus } from "@/lib/posts";
import { rateLimit } from "@/lib/rate-limit";

// Rate-limit keys use a token digest, never the raw token.
function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex").slice(0, 16);
}

async function clientIp(): Promise<string> {
  const headerStore = await headers();
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}

const decisionSchema = z.object({
  decision: z.enum(["approved", "changes"]),
  decidedName: z.string().trim().min(1).max(120),
  comment: z
    .string()
    .trim()
    .max(5000)
    .transform((value) => (value === "" ? null : value)),
});

export async function decideAction(token: string, formData: FormData) {
  const ip = await clientIp();
  const ipLimit = rateLimit(`approve-post:ip:${ip}`, {
    limit: 10,
    windowMs: 60_000,
  });
  const tokenLimit = rateLimit(`approve-post:token:${tokenKey(token)}`, {
    limit: 20,
    windowMs: 60 * 60_000,
  });
  if (!ipLimit.allowed || !tokenLimit.allowed) {
    redirect(`/approve/${token}?e=slow`);
  }

  const verdict = await verifyApprovalToken(token);
  if (!verdict.ok) {
    // Page render will explain the link state; nothing to record.
    redirect(`/approve/${token}`);
  }

  const parsed = decisionSchema.safeParse({
    decision: formData.get("decision"),
    decidedName: formData.get("decidedName"),
    comment: formData.get("comment") ?? "",
  });
  if (!parsed.success) {
    redirect(`/approve/${token}?e=invalid`);
  }
  const { decision, decidedName, comment } = parsed.data;

  // Optional per-paragraph notes: fields named paragraph-note-<index>.
  const paragraphNotes: { index: number; body: string }[] = [];
  for (const [field, value] of formData.entries()) {
    const match = /^paragraph-note-(\d+)$/.exec(field);
    if (!match || typeof value !== "string") continue;
    const body = value.trim().slice(0, 2000);
    if (body) paragraphNotes.push({ index: Number(match[1]), body });
  }

  const headerStore = await headers();
  const userAgent = headerStore.get("user-agent")?.slice(0, 500) ?? null;

  const db = getDb();
  const [approval] = await db
    .insert(approvals)
    .values({
      postId: verdict.link.postId,
      approvalLinkId: verdict.link.id,
      decision,
      decidedName,
      comment,
      userAgent,
    })
    .returning();

  if (paragraphNotes.length > 0) {
    await db.insert(postComments).values(
      paragraphNotes.map((note) => ({
        postId: verdict.link.postId,
        approvalId: approval.id,
        paragraphIndex: note.index,
        body: note.body,
      })),
    );
  }

  await markLinkDecided(verdict.link.id);

  // Status transition: approved → approved; changes → back to draft for edits.
  const [context] = await db
    .select({
      post: posts,
      client: clients,
      workspace: workspaces,
      ownerEmail: users.email,
    })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .innerJoin(workspaces, eq(clients.workspaceId, workspaces.id))
    .innerJoin(users, eq(workspaces.ownerUserId, users.id))
    .where(eq(posts.id, verdict.link.postId));

  if (context) {
    await transitionPostStatus({
      postId: context.post.id,
      from: context.post.status,
      to: decision === "approved" ? "approved" : "draft",
    });

    const hoursToDecision =
      Math.round(
        ((Date.now() - verdict.link.createdAt.getTime()) / 3_600_000) * 10,
      ) / 10;

    await logEvent("approval_decided", {
      workspaceId: context.workspace.id,
      meta: {
        post_id: context.post.id,
        client_id: context.client.id,
        decision,
        hours_to_decision: hoursToDecision,
      },
    });

    const postUrl = `${process.env.APP_URL ?? "http://localhost:3000"}/app/posts/${context.post.id}`;
    const { html, text } = renderEmail({
      heading:
        decision === "approved"
          ? `${context.client.name} approved a post`
          : `${context.client.name} requested changes`,
      paragraphs: [
        decision === "approved"
          ? `${decidedName} approved the post for ${context.client.name}. It's in your queue, ready to publish.`
          : `${decidedName} requested changes on the post for ${context.client.name}.`,
        ...(comment ? [`“${comment}”`] : []),
      ],
      button: { label: "Open the post", url: postUrl },
    });
    await sendEmail({
      to: context.ownerEmail,
      workspaceId: context.workspace.id,
      kind: "decision_notification",
      subject:
        decision === "approved"
          ? `✅ ${context.client.name} approved a post`
          : `✏️ ${context.client.name} requested changes`,
      text,
      html,
    });

    await createNotification({
      workspaceId: context.workspace.id,
      type: decision === "approved" ? "approval_approved" : "approval_changes",
      title:
        decision === "approved"
          ? `${context.client.name} approved a post`
          : `${context.client.name} requested changes`,
      body: comment ? `“${comment}”` : `Decided by ${decidedName}`,
      href: `/app/posts/${context.post.id}`,
    });
  }

  redirect(`/approve/${token}`);
}
