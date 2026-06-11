"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { clients, posts, statusHistory } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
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
