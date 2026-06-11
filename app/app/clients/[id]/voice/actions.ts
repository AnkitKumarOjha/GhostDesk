"use server";

import { and, desc, eq, inArray, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import {
  clientPosts,
  clients,
  editDiffs,
  postComments,
  posts,
  voiceSpecs,
} from "@/db/schema";
import { aiEmbed } from "@/lib/ai";
import { extractVoiceSpec } from "@/lib/ai/extract";
import { applyProposals, proposeTuneUp } from "@/lib/ai/tune-up";
import { requireWorkspace } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import type { VoiceSpec } from "@/lib/voice-spec";
import { voiceSpecFromForm } from "@/lib/voice-spec-form";
import {
  MAX_POSTS_PER_PASTE,
  MAX_VOICE_POST_LENGTH,
  splitBulkPosts,
} from "@/lib/voice-posts";

const optionalShort = z
  .string()
  .trim()
  .max(500)
  .transform((value) => (value === "" ? null : value))
  .nullish();

const voicePostSchema = z.object({
  text: z.string().trim().min(1).max(MAX_VOICE_POST_LENGTH),
  url: optionalShort,
  perfNote: optionalShort,
});

async function requireClientInWorkspace(clientId: string) {
  const { workspace } = await requireWorkspace();
  const client = await getDb().query.clients.findFirst({
    where: and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();
  return { workspace, client };
}

/**
 * Embeddings degrade gracefully: a missing key or quota error saves the post
 * without an embedding (retrieval skips it; re-saving recomputes it).
 */
async function embedOrNull(
  text: string,
  workspaceId: string,
): Promise<number[] | null> {
  try {
    return await aiEmbed(text, { workspaceId });
  } catch (error) {
    console.error("voice post embedding failed; saving without one:", error);
    return null;
  }
}

function voicePath(clientId: string) {
  return `/app/clients/${clientId}/voice`;
}

export async function addVoicePostsBulkAction(
  clientId: string,
  formData: FormData,
) {
  const { workspace } = await requireClientInWorkspace(clientId);
  const chunks = splitBulkPosts(String(formData.get("bulk") ?? ""));

  if (chunks.length === 0) {
    redirect(`${voicePath(clientId)}?error=empty`);
  }
  if (
    chunks.length > MAX_POSTS_PER_PASTE ||
    chunks.some((chunk) => chunk.length > MAX_VOICE_POST_LENGTH)
  ) {
    redirect(`${voicePath(clientId)}?error=too-large`);
  }

  const db = getDb();
  for (const text of chunks) {
    await db.insert(clientPosts).values({
      clientId,
      text,
      embedding: await embedOrNull(text, workspace.id),
    });
  }

  await logEvent("voice_posts_added", {
    workspaceId: workspace.id,
    meta: { client_id: clientId, count: chunks.length, mode: "bulk" },
  });

  revalidatePath(voicePath(clientId));
  redirect(`${voicePath(clientId)}?added=${chunks.length}`);
}

export async function addVoicePostAction(clientId: string, formData: FormData) {
  const { workspace } = await requireClientInWorkspace(clientId);

  const parsed = voicePostSchema.safeParse({
    text: formData.get("text"),
    url: formData.get("url"),
    perfNote: formData.get("perfNote"),
  });
  if (!parsed.success) {
    redirect(`${voicePath(clientId)}?error=invalid`);
  }

  await getDb()
    .insert(clientPosts)
    .values({
      clientId,
      ...parsed.data,
      embedding: await embedOrNull(parsed.data.text, workspace.id),
    });

  await logEvent("voice_posts_added", {
    workspaceId: workspace.id,
    meta: { client_id: clientId, count: 1, mode: "single" },
  });

  revalidatePath(voicePath(clientId));
  redirect(`${voicePath(clientId)}?added=1`);
}

export async function updateVoicePostAction(
  clientId: string,
  voicePostId: string,
  formData: FormData,
) {
  const { workspace } = await requireClientInWorkspace(clientId);
  const db = getDb();

  const existing = await db.query.clientPosts.findFirst({
    where: and(
      eq(clientPosts.id, voicePostId),
      eq(clientPosts.clientId, clientId),
    ),
  });
  if (!existing) notFound();

  const parsed = voicePostSchema.safeParse({
    text: formData.get("text"),
    url: formData.get("url"),
    perfNote: formData.get("perfNote"),
  });
  if (!parsed.success) {
    redirect(`${voicePath(clientId)}?error=invalid`);
  }

  // Only recompute the embedding when the text actually changed.
  const embedding =
    parsed.data.text === existing.text
      ? existing.embedding
      : await embedOrNull(parsed.data.text, workspace.id);

  await db
    .update(clientPosts)
    .set({ ...parsed.data, embedding })
    .where(eq(clientPosts.id, voicePostId));

  revalidatePath(voicePath(clientId));
  redirect(voicePath(clientId));
}

async function nextVoiceSpecVersion(clientId: string): Promise<number> {
  const [latest] = await getDb()
    .select({ version: max(voiceSpecs.version) })
    .from(voiceSpecs)
    .where(eq(voiceSpecs.clientId, clientId));
  return (latest?.version ?? 0) + 1;
}

export async function saveVoiceSpecAction(clientId: string, formData: FormData) {
  const { workspace } = await requireClientInWorkspace(clientId);

  const spec = voiceSpecFromForm(formData);
  if (!spec) {
    redirect(`${voicePath(clientId)}/spec?error=invalid`);
  }

  const version = await nextVoiceSpecVersion(clientId);
  await getDb()
    .insert(voiceSpecs)
    .values({ clientId, version, spec, source: "human" });

  await logEvent("voice_spec_edited", {
    workspaceId: workspace.id,
    meta: { client_id: clientId, version, source: "human" },
  });

  revalidatePath(`${voicePath(clientId)}/spec`);
  redirect(`${voicePath(clientId)}/spec?saved=${version}`);
}

export async function generateVoiceSpecAction(clientId: string) {
  const { workspace, client } = await requireClientInWorkspace(clientId);
  const db = getDb();

  const rows = await db.query.clientPosts.findMany({
    where: eq(clientPosts.clientId, clientId),
    columns: { text: true },
  });
  if (rows.length === 0) {
    redirect(`${voicePath(clientId)}?error=no-posts`);
  }

  let spec: VoiceSpec;
  try {
    spec = await extractVoiceSpec({
      postTexts: rows.map((row) => row.text),
      quiz: client.toneQuiz ?? null,
      workspaceId: workspace.id,
      clientId,
    });
  } catch (error) {
    console.error("voice spec extraction failed:", error);
    redirect(`${voicePath(clientId)}?error=extract-failed`);
  }

  const version = await nextVoiceSpecVersion(clientId);

  await db.insert(voiceSpecs).values({ clientId, version, spec, source: "ai" });

  await logEvent("voice_spec_created", {
    workspaceId: workspace.id,
    meta: { client_id: clientId, version, source: "ai", posts_count: rows.length },
  });

  revalidatePath(voicePath(clientId));
  redirect(`${voicePath(clientId)}?spec=${version}`);
}

function tuneUpPath(clientId: string) {
  return `${voicePath(clientId)}/tune-up`;
}

export async function proposeTuneUpAction(clientId: string) {
  const { workspace } = await requireClientInWorkspace(clientId);
  const db = getDb();

  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, clientId),
    orderBy: [desc(voiceSpecs.version)],
  });
  if (!latestSpec) {
    redirect(`${tuneUpPath(clientId)}?error=no-spec`);
  }

  // Evidence accumulated since the current spec version.
  const diffs = await db.query.editDiffs.findMany({
    where: eq(editDiffs.clientId, clientId),
    orderBy: [desc(editDiffs.createdAt)],
    limit: 20,
  });
  const clientPostIds = (
    await db.query.posts.findMany({
      where: eq(posts.clientId, clientId),
      columns: { id: true },
    })
  ).map((post) => post.id);
  const comments =
    clientPostIds.length > 0
      ? await db.query.postComments.findMany({
          where: inArray(postComments.postId, clientPostIds),
          orderBy: [desc(postComments.createdAt)],
          limit: 30,
        })
      : [];

  if (diffs.length === 0 && comments.length === 0) {
    redirect(`${tuneUpPath(clientId)}?error=no-evidence`);
  }

  try {
    const proposals = await proposeTuneUp({
      spec: latestSpec.spec,
      patternSummaries: diffs
        .map((diff) => diff.patternSummary)
        .filter((summary): summary is string => Boolean(summary)),
      clientComments: comments.map((comment) => comment.body),
      rawDiffSamples: diffs.slice(0, 5).map((diff) => diff.rawDiff),
      workspaceId: workspace.id,
      clientId,
    });
    await db
      .update(clients)
      .set({ tuneUpProposals: proposals })
      .where(eq(clients.id, clientId));
  } catch (error) {
    console.error("tune-up proposal failed:", error);
    redirect(`${tuneUpPath(clientId)}?error=propose-failed`);
  }

  revalidatePath(tuneUpPath(clientId));
  redirect(tuneUpPath(clientId));
}

export async function applyTuneUpAction(clientId: string, formData: FormData) {
  const { workspace, client } = await requireClientInWorkspace(clientId);
  const db = getDb();

  const proposals = client.tuneUpProposals ?? [];
  const accepted = proposals.filter(
    (_, index) => formData.get(`accept${index}`) === "on",
  );

  if (accepted.length > 0) {
    const latestSpec = await db.query.voiceSpecs.findFirst({
      where: eq(voiceSpecs.clientId, clientId),
      orderBy: [desc(voiceSpecs.version)],
    });
    if (!latestSpec) {
      redirect(`${tuneUpPath(clientId)}?error=no-spec`);
    }
    const version = await nextVoiceSpecVersion(clientId);
    await db.insert(voiceSpecs).values({
      clientId,
      version,
      spec: applyProposals(latestSpec.spec, accepted),
      source: "flywheel",
    });
    await logEvent("voice_spec_edited", {
      workspaceId: workspace.id,
      meta: {
        client_id: clientId,
        version,
        source: "flywheel",
        accepted: accepted.length,
        rejected: proposals.length - accepted.length,
      },
    });
  }

  // Reviewed either way — clear the pending proposals.
  await db
    .update(clients)
    .set({ tuneUpProposals: null })
    .where(eq(clients.id, clientId));

  revalidatePath(tuneUpPath(clientId));
  revalidatePath(`${voicePath(clientId)}/spec`);
  redirect(
    accepted.length > 0
      ? `${voicePath(clientId)}/spec?saved=flywheel`
      : `${tuneUpPath(clientId)}?dismissed=1`,
  );
}

export async function deleteVoicePostAction(
  clientId: string,
  voicePostId: string,
) {
  await requireClientInWorkspace(clientId);

  await getDb()
    .delete(clientPosts)
    .where(
      and(eq(clientPosts.id, voicePostId), eq(clientPosts.clientId, clientId)),
    );

  revalidatePath(voicePath(clientId));
  redirect(voicePath(clientId));
}
