"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { approvalLinks, clients, posts, statusHistory } from "@/db/schema";
import { issueApprovalLink } from "@/lib/approval-tokens";
import { requireWorkspace } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { logEvent } from "@/lib/events";
import { canDragTo, isPostStatus } from "@/lib/post-status";
import { countPostChars } from "@/lib/post-text";
import { getPostForWorkspace, transitionPostStatus } from "@/lib/posts";

const briefSchema = z.string().trim().min(1).max(2000);

export async function createPostAction(clientId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) {
    redirect("/app/clients?error=not-found");
  }

  const parsed = briefSchema.safeParse(formData.get("brief"));
  if (!parsed.success) {
    redirect(`/app/clients/${clientId}?error=invalid-brief`);
  }

  const [post] = await db
    .insert(posts)
    .values({ clientId, brief: parsed.data, status: "idea" })
    .returning();

  await db.insert(statusHistory).values({
    postId: post.id,
    from: null,
    to: "idea",
  });

  revalidatePath(`/app/clients/${clientId}`);
}

const contentSchema = z.object({
  currentText: z
    .string()
    .max(20000)
    .transform((value) => (value === "" ? null : value)),
  scheduledFor: z
    .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
    .transform((value) => (value === "" ? null : value)),
});

export async function updatePostContentAction(
  postId: string,
  formData: FormData,
) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }

  const parsed = contentSchema.safeParse({
    currentText: formData.get("currentText") ?? "",
    scheduledFor: formData.get("scheduledFor") ?? "",
  });
  if (!parsed.success) {
    redirect(`/app/posts/${postId}?error=invalid`);
  }

  const { currentText, scheduledFor } = parsed.data;
  await db
    .update(posts)
    .set({
      currentText,
      scheduledFor,
      charCount: currentText ? countPostChars(currentText) : null,
      updatedAt: new Date(),
    })
    .where(eq(posts.id, postId));

  // Writing text on an idea makes it a draft (recorded in status_history).
  if (row.post.status === "idea" && currentText) {
    await transitionPostStatus({ postId, from: "idea", to: "draft" });
  }

  revalidatePath(`/app/posts/${postId}`);
  revalidatePath(`/app/clients/${row.post.clientId}`);
  redirect(`/app/posts/${postId}?saved=1`);
}

export async function sendForApprovalAction(postId: string) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }
  const { post, client } = row;

  if (!post.currentText?.trim()) {
    redirect(`/app/posts/${postId}?error=no-text`);
  }

  // Snapshot what was sent; resend revokes any previous active link. The
  // per-link snapshot preserves each round's version for the client to
  // compare against on re-review.
  const link = await issueApprovalLink(postId, { sentText: post.currentText });
  await db
    .update(posts)
    .set({ sentText: post.currentText, updatedAt: new Date() })
    .where(eq(posts.id, postId));

  if (post.status !== "in_review") {
    await transitionPostStatus({
      postId,
      from: post.status,
      to: "in_review",
    });
  }

  const approvalUrl = `${process.env.APP_URL ?? "http://localhost:3000"}/approve/${link.token}`;

  let emailed = false;
  if (client.email) {
    const result = await sendEmail({
      to: client.email,
      subject: `${client.name}, a post is ready for your review`,
      text: [
        `Hi ${client.name},`,
        "",
        `${workspace.name} has a LinkedIn post ready for you to review.`,
        "",
        `Review and approve it here (no login needed):`,
        approvalUrl,
        "",
        `The link expires in 14 days.`,
      ].join("\n"),
    });
    emailed = result.sent;
  }

  await logEvent("approval_link_sent", {
    workspaceId: workspace.id,
    meta: {
      post_id: postId,
      client_id: client.id,
      client_email: client.email,
      emailed,
    },
  });

  revalidatePath(`/app/posts/${postId}`);
  redirect(`/app/posts/${postId}?sent=${emailed ? "emailed" : "link-only"}`);
}

export async function markPublishedAction(postId: string) {
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/queue?error=not-found");
  }
  if (row.post.status !== "approved") {
    redirect("/app/queue?error=not-approved");
  }

  await transitionPostStatus({
    postId,
    from: row.post.status,
    to: "published",
    extra: { publishedAt: new Date() },
  });

  await logEvent("post_published", {
    workspaceId: workspace.id,
    meta: { post_id: postId, client_id: row.post.clientId },
  });

  revalidatePath("/app/queue");
  revalidatePath(`/app/clients/${row.post.clientId}`);
  redirect("/app/queue?published=1");
}

export async function toggleLinkNudgesAction(postId: string, linkId: string) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }

  const link = await db.query.approvalLinks.findFirst({
    where: and(eq(approvalLinks.id, linkId), eq(approvalLinks.postId, postId)),
  });
  if (link) {
    await db
      .update(approvalLinks)
      .set({ nudgesEnabled: !link.nudgesEnabled })
      .where(eq(approvalLinks.id, linkId));
  }

  revalidatePath(`/app/posts/${postId}`);
  redirect(`/app/posts/${postId}`);
}

export async function movePostAction(postId: string, to: string) {
  const { workspace } = await requireWorkspace();

  if (!isPostStatus(to)) return { error: "Invalid status" };

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) return { error: "Post not found" };

  if (!canDragTo(row.post.status, to)) {
    return {
      error:
        to === "published"
          ? "Use “Mark as published” in the queue to publish."
          : "Post is already there.",
    };
  }

  await transitionPostStatus({ postId, from: row.post.status, to });

  revalidatePath(`/app/clients/${row.post.clientId}`);
  return { ok: true };
}
