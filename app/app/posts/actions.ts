"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import {
  approvalLinks,
  clients,
  editDiffs,
  metrics,
  posts,
  statusHistory,
  voiceSpecs,
} from "@/db/schema";
import { critiquePost } from "@/lib/ai/critique";
import { summarizeEditPattern } from "@/lib/ai/edit-patterns";
import { generateVariants, type GeneratedVariant } from "@/lib/ai/generate";
import { rewriteSelection } from "@/lib/ai/rewrite";
import { diffWords } from "@/lib/diff";
import { changedCharsRatio, renderRawDiff } from "@/lib/edit-diffs";
import { issueApprovalLink } from "@/lib/approval-tokens";
import { requireWorkspace } from "@/lib/auth";
import { loadBlacklistRules } from "@/lib/blacklist";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { canDragTo, isPostStatus } from "@/lib/post-status";
import { countPostChars } from "@/lib/post-text";
import { getPostForWorkspace, transitionPostStatus } from "@/lib/posts";
import { retrieveExemplars } from "@/lib/retrieval";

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

/** Applies a chosen/sole variant to the post and records idea → draft. */
async function applyVariantToPost(
  postId: string,
  status: string,
  variant: GeneratedVariant,
  extra: { aiVariants: GeneratedVariant[] | null },
) {
  await getDb()
    .update(posts)
    .set({
      aiDraftText: variant.draftText,
      currentText: variant.text,
      aiCritique: variant.critique,
      aiVariants: extra.aiVariants,
      charCount: countPostChars(variant.text),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, postId));
  if (status === "idea") {
    await transitionPostStatus({ postId, from: "idea", to: "draft" });
  }
}

export async function generateDraftAction(postId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }
  const { post, client } = row;

  if (!post.brief?.trim()) {
    redirect(`/app/posts/${postId}?error=no-brief`);
  }

  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [desc(voiceSpecs.version)],
  });
  if (!latestSpec) {
    redirect(`/app/posts/${postId}?error=no-spec`);
  }

  const variants = formData.get("variants") === "3" ? 3 : 1;
  const angle = String(formData.get("angle") ?? "").trim() || null;
  const lengthRaw = Number(String(formData.get("lengthTarget") ?? "").trim());
  const lengthTarget =
    Number.isFinite(lengthRaw) && lengthRaw >= 100 && lengthRaw <= 3000
      ? Math.round(lengthRaw)
      : null;

  const [{ exemplars }, blacklistRules] = await Promise.all([
    retrieveExemplars(client.id, post.brief, { workspaceId: workspace.id }),
    loadBlacklistRules(),
  ]);

  let generated: GeneratedVariant[];
  try {
    generated = await generateVariants({
      spec: latestSpec.spec,
      exemplars,
      blacklistRules,
      brief: post.brief,
      angle,
      lengthTarget,
      variants,
      workspaceId: workspace.id,
      clientId: client.id,
    });
  } catch (error) {
    console.error("draft generation failed:", error);
    redirect(`/app/posts/${postId}?error=generate-failed`);
  }

  if (variants === 1) {
    await applyVariantToPost(postId, post.status, generated[0], {
      aiVariants: null,
    });
  } else {
    // Persist all three; the editor shows a picker until one is chosen.
    await db
      .update(posts)
      .set({ aiVariants: generated, updatedAt: new Date() })
      .where(eq(posts.id, postId));
  }

  await logEvent("draft_generated", {
    workspaceId: workspace.id,
    meta: {
      post_id: postId,
      client_id: client.id,
      variants,
      model: generated[0]?.model,
      voice_match_score: generated[0]?.critique.voice_match_score,
      rewritten: generated[0]?.rewritten,
    },
  });

  revalidatePath(`/app/posts/${postId}`);
  revalidatePath(`/app/clients/${client.id}`);
  redirect(`/app/posts/${postId}?generated=${variants}`);
}

export async function chooseVariantAction(postId: string, index: number) {
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }
  const variant = row.post.aiVariants?.[index];
  if (!variant) {
    redirect(`/app/posts/${postId}?error=variant-gone`);
  }

  await applyVariantToPost(postId, row.post.status, variant, {
    aiVariants: null,
  });

  revalidatePath(`/app/posts/${postId}`);
  revalidatePath(`/app/clients/${row.post.clientId}`);
  redirect(`/app/posts/${postId}?chosen=1`);
}

/** Standalone Voice Check (SPEC §4.7): critique current_text, store flags. */
export async function voiceCheckAction(postId: string) {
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

  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [desc(voiceSpecs.version)],
  });
  if (!latestSpec) {
    redirect(`/app/posts/${postId}?error=no-spec`);
  }

  try {
    const critique = await critiquePost({
      draft: post.currentText,
      spec: latestSpec.spec,
      blacklistRules: await loadBlacklistRules(),
      workspaceId: workspace.id,
      clientId: client.id,
    });
    await db
      .update(posts)
      .set({ aiCritique: critique, updatedAt: new Date() })
      .where(eq(posts.id, postId));
  } catch (error) {
    console.error("voice check failed:", error);
    redirect(`/app/posts/${postId}?error=generate-failed`);
  }

  await logEvent("voice_check_run", {
    workspaceId: workspace.id,
    meta: { post_id: postId, client_id: client.id },
  });

  revalidatePath(`/app/posts/${postId}`);
  redirect(`/app/posts/${postId}?checked=1`);
}

/** Called from the editor with the selected fragment; returns the rewrite. */
export async function rewriteSelectionAction(
  postId: string,
  selection: string,
): Promise<{ text?: string; error?: string }> {
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) return { error: "Post not found." };

  const trimmed = selection?.trim() ?? "";
  if (trimmed.length < 5 || trimmed.length > 2000) {
    return { error: "Select between 5 and 2,000 characters to rewrite." };
  }

  const latestSpec = await getDb().query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, row.post.clientId),
    orderBy: [desc(voiceSpecs.version)],
  });
  if (!latestSpec) {
    return { error: "No voice spec yet — extract one in voice training." };
  }

  try {
    const { exemplars } = await retrieveExemplars(row.post.clientId, trimmed, {
      workspaceId: workspace.id,
    });
    const text = await rewriteSelection({
      selection: trimmed,
      spec: latestSpec.spec,
      exemplars,
      workspaceId: workspace.id,
      clientId: row.post.clientId,
    });
    return { text };
  } catch (error) {
    console.error("rewrite selection failed:", error);
    return { error: "Rewrite failed — check your AI provider key." };
  }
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

  // Flywheel capture (SPEC §4.8): how did the human edit the AI draft before
  // sending? Best-effort — never blocks the send.
  if (post.aiDraftText && post.currentText !== post.aiDraftText) {
    const segments = diffWords(post.aiDraftText, post.currentText);
    const rawDiff = renderRawDiff(segments);
    let patternSummary: string | null = null;
    try {
      patternSummary = await summarizeEditPattern({
        rawDiff,
        workspaceId: workspace.id,
        clientId: client.id,
      });
    } catch (error) {
      console.error("edit pattern summary failed; storing diff without it:", error);
    }
    await db.insert(editDiffs).values({
      postId,
      clientId: client.id,
      rawDiff,
      patternSummary,
    });
    await logEvent("edits_per_draft", {
      workspaceId: workspace.id,
      meta: {
        post_id: postId,
        client_id: client.id,
        chars_changed_ratio: changedCharsRatio(segments, post.aiDraftText.length),
      },
    });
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
    const { html, text } = renderEmail({
      heading: `${client.name}, a post is ready for your review`,
      paragraphs: [
        `Hi ${client.name},`,
        `${workspace.name} has a LinkedIn post ready for you to review. No login needed — just tap to approve or request changes.`,
      ],
      button: { label: "Review the post", url: approvalUrl },
      footnote: "The link expires in 14 days.",
    });
    const result = await sendEmail({
      to: client.email,
      workspaceId: workspace.id,
      kind: "approval_link",
      subject: `${client.name}, a post is ready for your review`,
      text,
      html,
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

// SPEC §4.13: all seven metrics are optional non-negative ints.
const METRIC_FIELDS = [
  "impressions",
  "reactions",
  "comments",
  "reposts",
  "dms",
  "leads",
  "meetings",
] as const;

const metricValue = z
  .union([z.literal(""), z.coerce.number().int().min(0).max(1_000_000_000)])
  .transform((value) => (value === "" ? null : value));

const metricsSchema = z.object(
  Object.fromEntries(METRIC_FIELDS.map((field) => [field, metricValue])) as {
    [K in (typeof METRIC_FIELDS)[number]]: typeof metricValue;
  },
);

export async function saveMetricsAction(postId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const row = await getPostForWorkspace(postId, workspace.id);
  if (!row) {
    redirect("/app/clients?error=not-found");
  }
  if (row.post.status !== "published") {
    redirect(`/app/posts/${postId}?error=not-published`);
  }

  const parsed = metricsSchema.safeParse(
    Object.fromEntries(
      METRIC_FIELDS.map((field) => [field, formData.get(field) ?? ""]),
    ),
  );
  if (!parsed.success) {
    redirect(`/app/posts/${postId}?error=invalid-metrics`);
  }

  // One metrics row per post: editable later (SPEC §4.13), entered_at refreshed.
  const existing = await db.query.metrics.findFirst({
    where: eq(metrics.postId, postId),
  });
  if (existing) {
    await db
      .update(metrics)
      .set({ ...parsed.data, enteredAt: new Date() })
      .where(eq(metrics.id, existing.id));
  } else {
    await db.insert(metrics).values({ ...parsed.data, postId });
  }

  await logEvent("metrics_entered", {
    workspaceId: workspace.id,
    meta: { post_id: postId, client_id: row.post.clientId },
  });

  revalidatePath(`/app/posts/${postId}`);
  redirect(`/app/posts/${postId}?metrics=saved`);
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
