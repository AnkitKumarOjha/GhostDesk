// Tone quiz (SPEC §4.5) — 5 questions captured at client creation, stored on
// clients.tone_quiz. The "never use" answer is the per-client banned list,
// merged with the global AI-tell blacklist when matching/generating.
import { z } from "zod";

export const SENTENCE_STYLES = ["punchy", "flowing", "mixed"] as const;
export const EMOJI_POLICIES = ["never", "rarely", "often"] as const;
export const POST_ENDINGS = [
  "question",
  "cta",
  "statement",
  "story_close",
] as const;

export interface ToneQuiz {
  /** Q1: three opinions the client actually holds. */
  opinions: string | null;
  /** Q2: words/phrases they would NEVER use (raw text; see parseBannedPhrases). */
  neverUse: string | null;
  /** Q3 */
  sentenceStyle: (typeof SENTENCE_STYLES)[number] | null;
  /** Q4 */
  emojiPolicy: (typeof EMOJI_POLICIES)[number] | null;
  /** Q4 follow-up: which emojis, when policy isn't "never". */
  emojiWhich: string | null;
  /** Q5: how their posts usually end. */
  postEndings: (typeof POST_ENDINGS)[number] | null;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullish()
    .transform((value) => value ?? null);

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(""), z.enum(values)])
    .transform((value) => (value === "" ? null : value))
    .nullish()
    .transform((value) => value ?? null);

/** Zod shape for the quiz form fields; spread into the client form schema. */
export const toneQuizFields = {
  opinions: optionalText(2000),
  neverUse: optionalText(2000),
  sentenceStyle: optionalEnum(SENTENCE_STYLES),
  emojiPolicy: optionalEnum(EMOJI_POLICIES),
  emojiWhich: optionalText(500),
  postEndings: optionalEnum(POST_ENDINGS),
};

type ToneQuizInput = z.infer<ReturnType<typeof z.object<typeof toneQuizFields>>>;

/** Collapses an all-empty quiz to null so untouched forms store nothing. */
export function buildToneQuiz(data: ToneQuizInput): ToneQuiz | null {
  const quiz: ToneQuiz = {
    opinions: data.opinions,
    neverUse: data.neverUse,
    sentenceStyle: data.sentenceStyle,
    emojiPolicy: data.emojiPolicy,
    emojiWhich: data.emojiWhich,
    postEndings: data.postEndings,
  };
  return Object.values(quiz).every((value) => value === null) ? null : quiz;
}

/**
 * Parses the free-text "never use" answer into the per-client banned list:
 * split on newlines/commas/semicolons, trimmed, deduped case-insensitively.
 */
export function parseBannedPhrases(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const phrase = part.trim();
    const key = phrase.toLowerCase();
    if (phrase && !seen.has(key)) {
      seen.add(key);
      phrases.push(phrase);
    }
  }
  return phrases;
}
