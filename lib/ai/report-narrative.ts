// One-call report narrative (SPEC §4.14): short, pipeline-first, editable by
// the ghostwriter before sharing.
import { aiGenerateText, type AiDeps } from "@/lib/ai";
import type { MonthSummary } from "@/lib/reports";
import { cleanDraftOutput } from "./draft";

export const NARRATIVE_SYSTEM = `You write the narrative paragraph of a monthly LinkedIn performance report that a ghostwriter shares with their client.

Rules:
- Lead with pipeline outcomes (meetings booked, leads/conversations, DMs) before reach metrics (impressions, reactions). Pipeline is the value story.
- Use ONLY the numbers provided. Never invent or extrapolate numbers.
- 3 to 5 sentences. Warm but factual; no hype words. Plain text, no markdown.
- Write in first person plural ("we") addressing the client by name.
- If pipeline numbers are all zero, focus on consistency and reach honestly.
- Output the paragraph only.`;

export function buildNarrativePrompt(opts: {
  clientName: string;
  monthLabel: string;
  summary: MonthSummary;
}): string {
  const { totals, postCount } = opts.summary;
  return [
    `Client: ${opts.clientName}`,
    `Month: ${opts.monthLabel}`,
    `Posts published: ${postCount}`,
    `Meetings booked: ${totals.meetings}`,
    `Leads / conversations started: ${totals.leads}`,
    `DMs received: ${totals.dms}`,
    `Impressions: ${totals.impressions}`,
    `Reactions: ${totals.reactions}`,
    `Comments: ${totals.comments}`,
    `Reposts: ${totals.reposts}`,
  ].join("\n");
}

/** Deterministic fallback so report generation never depends on the LLM. */
export function fallbackNarrative(opts: {
  clientName: string;
  monthLabel: string;
  summary: MonthSummary;
}): string {
  const { totals, postCount } = opts.summary;
  const pipeline =
    totals.meetings + totals.leads + totals.dms > 0
      ? `The work generated ${totals.meetings} meeting${totals.meetings === 1 ? "" : "s"}, ${totals.leads} lead${totals.leads === 1 ? "" : "s"}, and ${totals.dms} DM${totals.dms === 1 ? "" : "s"}.`
      : "Pipeline activity is still warming up — consistency compounds.";
  return `${opts.clientName}, here's your ${opts.monthLabel} summary. We published ${postCount} post${postCount === 1 ? "" : "s"}. ${pipeline} Reach for the month: ${totals.impressions.toLocaleString("en-US")} impressions, ${totals.reactions.toLocaleString("en-US")} reactions, and ${totals.comments.toLocaleString("en-US")} comments.`;
}

export async function draftReportNarrative(
  opts: {
    clientName: string;
    monthLabel: string;
    summary: MonthSummary;
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<string> {
  const result = await aiGenerateText(
    {
      pass: "draft",
      system: NARRATIVE_SYSTEM,
      prompt: buildNarrativePrompt(opts),
      temperature: 0.4,
      maxOutputTokens: 2048,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId, step: "report_narrative" },
    },
    deps,
  );
  return cleanDraftOutput(result.text);
}
