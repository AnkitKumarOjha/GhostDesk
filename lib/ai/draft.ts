// DRAFT pass (SPEC §6.2): system = voice spec rendered compactly + exemplars
// + global rules; user = brief/angle/length. The system block is deterministic
// for a given spec version + exemplar set, so it forms a stable, cacheable
// prompt prefix (see lib/ai prompt caching).
import { aiGenerateText, type AiDeps } from "@/lib/ai";
import type { VoiceSpec } from "@/lib/voice-spec";

export const LINKEDIN_CHAR_LIMIT = 3000;

const joinOrDash = (values: string[], separator = "; ") =>
  values.length > 0 ? values.join(separator) : "—";

/** Deterministic, compact text rendering of a voice spec for prompts. */
export function renderVoiceSpecCompact(spec: VoiceSpec): string {
  const stats = spec.sentence_stats;
  const distribution = stats.length_distribution;
  const lines = [
    "VOICE SPEC",
    `Sentences: avg ${stats.avg_sentence_length_words} words; ${distribution.short_pct}% short / ${distribution.medium_pct}% medium / ${distribution.long_pct}% long; paragraphs: ${stats.paragraph_style}`,
    "Hooks they actually use:",
    ...spec.hooks.map(
      (hook) =>
        `- ${hook.pattern}: ${hook.examples.map((example) => `"${example}"`).join(" | ")}`,
    ),
    `Formatting: line breaks: ${spec.formatting.line_break_habits}; lists: ${spec.formatting.list_usage}; emojis: ${spec.formatting.emoji_policy} (observed: ${joinOrDash(spec.formatting.observed_emojis, " ")}); capitalization: ${spec.formatting.capitalization_quirks}; punctuation: ${spec.formatting.punctuation_quirks}`,
    `Signature phrases (use naturally): ${joinOrDash(spec.vocabulary.signature_phrases)}`,
    `NEVER use: ${joinOrDash(spec.vocabulary.banned_words)}`,
    `Opinions & stances: ${joinOrDash(spec.opinions_and_stances)}`,
    `Story patterns: ${joinOrDash(spec.story_patterns)}`,
    `How posts end: ${spec.cta_style}`,
    `Topics: ${joinOrDash(spec.topics)}`,
  ];
  return lines.join("\n");
}

/** Global rules per SPEC §6.2, plus LinkedIn plain-text constraints. */
export const DRAFT_RULES = `RULES
- Write AS the client, in first person. You are not an assistant; you are them.
- Obey the NEVER-use list strictly.
- Match the sentence stats, paragraph style, and formatting habits above.
- No hashtag walls (3 hashtags max, only if the client uses them).
- At most ${LINKEDIN_CHAR_LIMIT} characters.
- Plain text only: no markdown, no unicode bold/italic. Preserve line breaks.
- Do not invent facts, numbers, clients, or events not given in the brief.
- Output the post text only — no preamble, no quotes around it, no commentary.`;

export function buildDraftSystem(spec: VoiceSpec, exemplars: string[]): string {
  const exemplarBlock =
    exemplars.length > 0
      ? `EXAMPLES OF THEIR REAL POSTS\n\n${exemplars
          .map((text, i) => `EXAMPLE ${i + 1}:\n${text}`)
          .join("\n\n")}`
      : "EXAMPLES OF THEIR REAL POSTS: none available yet.";
  return `You ghostwrite LinkedIn posts in this exact client voice.\n\n${renderVoiceSpecCompact(spec)}\n\n${exemplarBlock}\n\n${DRAFT_RULES}`;
}

export function buildDraftPrompt(opts: {
  brief: string;
  angle?: string | null;
  lengthTarget?: number | null;
}): string {
  const lines = [`Brief: ${opts.brief}`];
  if (opts.angle) lines.push(`Angle: ${opts.angle}`);
  // Models undershoot targets; hard bounds (tighter than the ±20% contract)
  // keep finals inside the eval window on both providers.
  lines.push(
    opts.lengthTarget
      ? `Length target: about ${opts.lengthTarget} characters. Hard bounds: write no fewer than ${Math.round(opts.lengthTarget * 0.9)} and no more than ${Math.round(opts.lengthTarget * 1.1)} characters.`
      : "Length: typical for this client's posts.",
  );
  return lines.join("\n");
}

/** Strips wrappers models sometimes add despite instructions. */
export function cleanDraftOutput(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/^```[a-z]*\n([\s\S]*?)\n```$/);
  if (fence) text = fence[1].trim();
  if (text.startsWith('"') && text.endsWith('"') && text.length > 1) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

export interface DraftResult {
  text: string;
  charCount: number;
  overLimit: boolean;
  model: string;
  provider: string;
}

export async function draftPost(
  opts: {
    spec: VoiceSpec;
    exemplars: string[];
    brief: string;
    angle?: string | null;
    lengthTarget?: number | null;
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<DraftResult> {
  const result = await aiGenerateText(
    {
      pass: "draft",
      system: buildDraftSystem(opts.spec, opts.exemplars),
      prompt: buildDraftPrompt(opts),
      temperature: 0.8,
      maxOutputTokens: 4096,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId },
    },
    deps,
  );
  const text = cleanDraftOutput(result.text);
  return {
    text,
    charCount: text.length,
    overLimit: text.length > LINKEDIN_CHAR_LIMIT,
    model: result.model,
    provider: result.provider,
  };
}
