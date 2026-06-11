// Voice tune-up (SPEC §4.8): accumulated edit patterns + client comments →
// proposed voice-spec field changes the ghostwriter accepts or rejects.
// Accepted proposals become a new spec version with source = "flywheel".
import { z } from "zod";
import { aiGenerateObject, type AiDeps } from "@/lib/ai";
import type { VoiceSpec } from "@/lib/voice-spec";
import { renderVoiceSpecCompact } from "./draft";

/**
 * Fields the tune-up may propose changes to. Strings are replaced wholesale;
 * array fields take one entry per line. Hooks and numeric sentence stats are
 * deliberately excluded — those need the full spec editor, not a one-click
 * accept.
 */
export const TUNABLE_FIELDS = [
  "formatting.line_break_habits",
  "formatting.list_usage",
  "formatting.emoji_policy",
  "formatting.capitalization_quirks",
  "formatting.punctuation_quirks",
  "cta_style",
  "vocabulary.signature_phrases",
  "vocabulary.banned_words",
  "opinions_and_stances",
  "story_patterns",
  "topics",
] as const;

export type TunableField = (typeof TUNABLE_FIELDS)[number];

export const tuneUpProposalSchema = z.object({
  proposals: z
    .array(
      z.object({
        field: z.enum(TUNABLE_FIELDS),
        current_value: z.string(),
        proposed_value: z.string(),
        reason: z.string(),
      }),
    )
    .max(8),
});

export type TuneUpProposals = z.infer<typeof tuneUpProposalSchema>;
export type TuneUpProposal = TuneUpProposals["proposals"][number];

const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Pure: applies accepted proposals to a spec, returning the new spec. */
export function applyProposals(
  spec: VoiceSpec,
  accepted: TuneUpProposal[],
): VoiceSpec {
  const next: VoiceSpec = structuredClone(spec);
  for (const proposal of accepted) {
    const value = proposal.proposed_value;
    switch (proposal.field) {
      case "formatting.line_break_habits":
        next.formatting.line_break_habits = value;
        break;
      case "formatting.list_usage":
        next.formatting.list_usage = value;
        break;
      case "formatting.emoji_policy":
        next.formatting.emoji_policy = value;
        break;
      case "formatting.capitalization_quirks":
        next.formatting.capitalization_quirks = value;
        break;
      case "formatting.punctuation_quirks":
        next.formatting.punctuation_quirks = value;
        break;
      case "cta_style":
        next.cta_style = value;
        break;
      case "vocabulary.signature_phrases":
        next.vocabulary.signature_phrases = lines(value);
        break;
      case "vocabulary.banned_words":
        next.vocabulary.banned_words = lines(value);
        break;
      case "opinions_and_stances":
        next.opinions_and_stances = lines(value);
        break;
      case "story_patterns":
        next.story_patterns = lines(value);
        break;
      case "topics":
        next.topics = lines(value);
        break;
    }
  }
  return next;
}

export const TUNE_UP_SYSTEM = `You maintain a "voice spec" used to ghostwrite LinkedIn posts for a client. You are shown:
1. The current spec.
2. Patterns observed when the human ghostwriter edited AI drafts before sending (these reveal where drafts keep missing the voice).
3. Comments the client left when reviewing posts.

Propose changes ONLY where the evidence clearly supports them — usually 0 to 4 proposals. Each proposal targets one allowed field. For list fields, proposed_value is the COMPLETE new list, one entry per line (not just additions). current_value must restate the field's present content. reason cites the specific pattern or comment that motivates the change. If the evidence is thin, propose nothing.`;

export function buildTuneUpPrompt(opts: {
  spec: VoiceSpec;
  patternSummaries: string[];
  clientComments: string[];
  rawDiffSamples: string[];
}): string {
  const list = (items: string[], empty: string) =>
    items.length > 0 ? items.map((item) => `- ${item}`).join("\n") : empty;
  return `${renderVoiceSpecCompact(opts.spec)}

OBSERVED EDIT PATTERNS (ghostwriter's edits to AI drafts, most recent first):
${list(opts.patternSummaries, "none recorded")}

CLIENT REVIEW COMMENTS:
${list(opts.clientComments, "none")}

RAW DIFF SAMPLES (deletions [-..-], insertions {+..+}):
${opts.rawDiffSamples.length > 0 ? opts.rawDiffSamples.join("\n---\n").slice(0, 8000) : "none"}`;
}

export async function proposeTuneUp(
  opts: {
    spec: VoiceSpec;
    patternSummaries: string[];
    clientComments: string[];
    rawDiffSamples: string[];
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<TuneUpProposal[]> {
  const result = await aiGenerateObject(
    {
      pass: "critique",
      system: TUNE_UP_SYSTEM,
      prompt: buildTuneUpPrompt(opts),
      schema: tuneUpProposalSchema,
      schemaName: "tune_up_proposals",
      temperature: 0.3,
      workspaceId: opts.workspaceId,
      eventMeta: {
        client_id: opts.clientId,
        step: "tune_up",
        patterns: opts.patternSummaries.length,
        comments: opts.clientComments.length,
      },
    },
    deps,
  );
  return result.object.proposals;
}
