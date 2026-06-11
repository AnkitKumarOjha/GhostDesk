"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { canCreateClient } from "@/lib/plan";
import { buildToneQuiz, toneQuizFields } from "@/lib/tone-quiz";

const optionalTrimmed = z
  .string()
  .trim()
  .max(500)
  .transform((value) => (value === "" ? null : value))
  .nullish();

const clientInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  roleHeadline: optionalTrimmed,
  company: optionalTrimmed,
  linkedinUrl: optionalTrimmed,
  email: z
    .string()
    .trim()
    .email()
    .nullish()
    .or(z.literal("").transform(() => null)),
  timezone: optionalTrimmed,
  cadencePerWeek: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(21)])
    .transform((value) => (value === "" ? null : value))
    .nullish(),
  notes: z
    .string()
    .trim()
    .max(5000)
    .transform((value) => (value === "" ? null : value))
    .nullish(),
  status: z.enum(["active", "paused", "archived"]).default("active"),
  nudgesEnabled: z
    .union([z.literal("on"), z.null()])
    .transform((value) => value === "on"),
  // Tone quiz (SPEC §4.5) — all optional, shown at client creation.
  ...toneQuizFields,
});

function parseClientForm(formData: FormData) {
  return clientInputSchema.safeParse({
    name: formData.get("name"),
    roleHeadline: formData.get("roleHeadline"),
    company: formData.get("company"),
    linkedinUrl: formData.get("linkedinUrl"),
    email: formData.get("email"),
    timezone: formData.get("timezone"),
    cadencePerWeek: formData.get("cadencePerWeek") ?? "",
    notes: formData.get("notes"),
    status: formData.get("status") ?? "active",
    nudgesEnabled: formData.get("nudgesEnabled"),
    opinions: formData.get("quizOpinions"),
    neverUse: formData.get("quizNeverUse"),
    sentenceStyle: formData.get("quizSentenceStyle"),
    emojiPolicy: formData.get("quizEmojiPolicy"),
    emojiWhich: formData.get("quizEmojiWhich"),
    postEndings: formData.get("quizPostEndings"),
  });
}

/** Splits parsed form data into client columns + the tone_quiz jsonb value. */
function toClientValues(data: z.infer<typeof clientInputSchema>) {
  const {
    opinions,
    neverUse,
    sentenceStyle,
    emojiPolicy,
    emojiWhich,
    postEndings,
    ...clientData
  } = data;
  return {
    ...clientData,
    toneQuiz: buildToneQuiz({
      opinions,
      neverUse,
      sentenceStyle,
      emojiPolicy,
      emojiWhich,
      postEndings,
    }),
  };
}

export async function createClientAction(formData: FormData) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  // Server-side plan gating: archived clients don't count toward the limit.
  const currentClientCount = await db.$count(
    clients,
    and(eq(clients.workspaceId, workspace.id), ne(clients.status, "archived")),
  );
  const gate = canCreateClient({
    plan: workspace.plan,
    founding: workspace.founding,
    currentClientCount,
  });
  if (!gate.allowed) {
    redirect("/app/clients?error=plan-limit");
  }

  const parsed = parseClientForm(formData);
  if (!parsed.success) {
    redirect("/app/clients/new?error=invalid");
  }

  const [client] = await db
    .insert(clients)
    .values({ ...toClientValues(parsed.data), workspaceId: workspace.id })
    .returning();

  await logEvent("client_created", { workspaceId: workspace.id });

  revalidatePath("/app/clients");
  redirect(`/app/clients/${client.id}`);
}

export async function updateClientAction(clientId: string, formData: FormData) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const parsed = parseClientForm(formData);
  if (!parsed.success) {
    redirect(`/app/clients/${clientId}/edit?error=invalid`);
  }

  const [updated] = await db
    .update(clients)
    .set(toClientValues(parsed.data))
    .where(
      and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
    )
    .returning();

  if (!updated) {
    redirect("/app/clients?error=not-found");
  }

  revalidatePath("/app/clients");
  revalidatePath(`/app/clients/${clientId}`);
  redirect(`/app/clients/${clientId}`);
}

export async function deleteClientAction(clientId: string) {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  try {
    await db
      .delete(clients)
      .where(
        and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
      );
  } catch {
    // FK violation: the client has posts or other data. Suggest archiving.
    redirect(`/app/clients/${clientId}?error=has-data`);
  }

  revalidatePath("/app/clients");
  redirect("/app/clients");
}
