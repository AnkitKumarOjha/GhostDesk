"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { clients, reports } from "@/db/schema";
import {
  draftReportNarrative,
  fallbackNarrative,
} from "@/lib/ai/report-narrative";
import { generateApprovalToken } from "@/lib/approval-tokens";
import { requireWorkspace } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { formatMonth, monthKey, summarizeMonth } from "@/lib/reports";
import { loadMonthRows } from "./data";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/);

async function requireClientInWorkspace(clientId: string) {
  const { workspace } = await requireWorkspace();
  const client = await getDb().query.clients.findFirst({
    where: and(eq(clients.id, clientId), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();
  return { workspace, client };
}

function reportPath(clientId: string, month: string) {
  return `/app/clients/${clientId}/reports?month=${month}`;
}

export async function generateNarrativeAction(clientId: string, month: string) {
  const { workspace, client } = await requireClientInWorkspace(clientId);
  if (!monthSchema.safeParse(month).success) {
    redirect(`/app/clients/${clientId}/reports?error=bad-month`);
  }
  const db = getDb();

  const summary = summarizeMonth(await loadMonthRows(clientId, month));
  const narrativeInput = {
    clientName: client.name,
    monthLabel: formatMonth(month),
    summary,
    workspaceId: workspace.id,
    clientId,
  };

  // The report must compile even when the LLM is down (SPEC: one call,
  // editable) — fall back to a deterministic summary sentence.
  let narrative: string;
  try {
    narrative = await draftReportNarrative(narrativeInput);
  } catch (error) {
    console.error("report narrative failed; using fallback:", error);
    narrative = fallbackNarrative(narrativeInput);
  }

  const existing = await db.query.reports.findFirst({
    where: and(
      eq(reports.clientId, clientId),
      eq(reports.month, monthKey(month)),
    ),
  });
  if (existing) {
    await db
      .update(reports)
      .set({ narrative })
      .where(eq(reports.id, existing.id));
  } else {
    await db
      .insert(reports)
      .values({ clientId, month: monthKey(month), narrative });
  }

  await logEvent("report_generated", {
    workspaceId: workspace.id,
    meta: { client_id: clientId, month, posts: summary.postCount },
  });

  revalidatePath(`/app/clients/${clientId}/reports`);
  redirect(`${reportPath(clientId, month)}&generated=1`);
}

/** Issues (or keeps) the read-only share token for a month's report. */
export async function enableShareAction(clientId: string, month: string) {
  await requireClientInWorkspace(clientId);
  if (!monthSchema.safeParse(month).success) {
    redirect(`/app/clients/${clientId}/reports?error=bad-month`);
  }
  const db = getDb();

  const existing = await db.query.reports.findFirst({
    where: and(
      eq(reports.clientId, clientId),
      eq(reports.month, monthKey(month)),
    ),
  });
  if (existing) {
    if (!existing.shareToken) {
      await db
        .update(reports)
        .set({ shareToken: generateApprovalToken() })
        .where(eq(reports.id, existing.id));
    }
  } else {
    await db.insert(reports).values({
      clientId,
      month: monthKey(month),
      shareToken: generateApprovalToken(),
    });
  }

  revalidatePath(`/app/clients/${clientId}/reports`);
  redirect(reportPath(clientId, month));
}

/** Revokes the share link (sets token null; old URLs stop working). */
export async function disableShareAction(clientId: string, month: string) {
  await requireClientInWorkspace(clientId);
  if (!monthSchema.safeParse(month).success) {
    redirect(`/app/clients/${clientId}/reports?error=bad-month`);
  }
  const db = getDb();

  const existing = await db.query.reports.findFirst({
    where: and(
      eq(reports.clientId, clientId),
      eq(reports.month, monthKey(month)),
    ),
  });
  if (existing?.shareToken) {
    await db
      .update(reports)
      .set({ shareToken: null })
      .where(eq(reports.id, existing.id));
  }

  revalidatePath(`/app/clients/${clientId}/reports`);
  redirect(reportPath(clientId, month));
}

export async function saveNarrativeAction(
  clientId: string,
  month: string,
  formData: FormData,
) {
  await requireClientInWorkspace(clientId);
  if (!monthSchema.safeParse(month).success) {
    redirect(`/app/clients/${clientId}/reports?error=bad-month`);
  }
  const db = getDb();

  const narrative = String(formData.get("narrative") ?? "")
    .trim()
    .slice(0, 5000);

  const existing = await db.query.reports.findFirst({
    where: and(
      eq(reports.clientId, clientId),
      eq(reports.month, monthKey(month)),
    ),
  });
  if (existing) {
    await db
      .update(reports)
      .set({ narrative: narrative || null })
      .where(eq(reports.id, existing.id));
  } else {
    await db
      .insert(reports)
      .values({ clientId, month: monthKey(month), narrative: narrative || null });
  }

  revalidatePath(`/app/clients/${clientId}/reports`);
  redirect(`${reportPath(clientId, month)}&saved=1`);
}
