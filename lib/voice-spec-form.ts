// Parses the editable voice-spec form (SPEC §4.6 — every field
// human-correctable) back into a validated VoiceSpec.
import { voiceSpecSchema, type VoiceSpec } from "@/lib/voice-spec";

/** Hook slots rendered in the form: existing hooks plus room to add new ones. */
export const MAX_HOOK_SLOTS = 6;

function linesOf(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function numberOf(value: FormDataEntryValue | null): number {
  return Number(String(value ?? "").trim());
}

export function voiceSpecFromForm(formData: FormData): VoiceSpec | null {
  const hooks: { pattern: string; examples: string[] }[] = [];
  for (let slot = 0; slot < MAX_HOOK_SLOTS; slot++) {
    const pattern = String(formData.get(`hookPattern${slot}`) ?? "").trim();
    const examples = linesOf(formData.get(`hookExamples${slot}`)).slice(0, 3);
    if (pattern && examples.length > 0) hooks.push({ pattern, examples });
  }

  const candidate = {
    sentence_stats: {
      avg_sentence_length_words: numberOf(formData.get("avgSentenceLength")),
      length_distribution: {
        short_pct: numberOf(formData.get("shortPct")),
        medium_pct: numberOf(formData.get("mediumPct")),
        long_pct: numberOf(formData.get("longPct")),
      },
      paragraph_style: String(formData.get("paragraphStyle") ?? ""),
    },
    hooks,
    formatting: {
      line_break_habits: String(formData.get("lineBreakHabits") ?? "").trim(),
      list_usage: String(formData.get("listUsage") ?? "").trim(),
      emoji_policy: String(formData.get("emojiPolicy") ?? "").trim(),
      observed_emojis: linesOf(formData.get("observedEmojis")),
      capitalization_quirks: String(
        formData.get("capitalizationQuirks") ?? "",
      ).trim(),
      punctuation_quirks: String(formData.get("punctuationQuirks") ?? "").trim(),
    },
    vocabulary: {
      signature_phrases: linesOf(formData.get("signaturePhrases")),
      banned_words: linesOf(formData.get("bannedWords")),
    },
    opinions_and_stances: linesOf(formData.get("opinions")),
    story_patterns: linesOf(formData.get("storyPatterns")),
    cta_style: String(formData.get("ctaStyle") ?? "").trim(),
    topics: linesOf(formData.get("topics")),
  };

  const parsed = voiceSpecSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
