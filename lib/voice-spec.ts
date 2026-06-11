// Voice spec (SPEC §4.6) — the structured artifact. The zod schema is shared
// by the extractor (JSON-schema output), the editable UI, and the critique
// pass. Verbatim enforcement guarantees hook examples and signature phrases
// are real quotes from the client's posts, never inventions.
import { z } from "zod";
import { parseBannedPhrases, type ToneQuiz } from "@/lib/tone-quiz";

const pct = z.number().min(0).max(100);

export const voiceSpecSchema = z.object({
  sentence_stats: z.object({
    avg_sentence_length_words: z.number().min(1),
    // Distribution of sentence lengths: short <8 words, medium 8–17, long ≥18.
    length_distribution: z.object({
      short_pct: pct,
      medium_pct: pct,
      long_pct: pct,
    }),
    paragraph_style: z.enum(["one_line", "blocks", "mixed"]),
  }),
  // Recurring opening patterns with verbatim examples from real posts.
  hooks: z.array(
    z.object({
      pattern: z.string(),
      examples: z.array(z.string()).min(1).max(3),
    }),
  ),
  formatting: z.object({
    line_break_habits: z.string(),
    list_usage: z.string(),
    emoji_policy: z.string(),
    observed_emojis: z.array(z.string()),
    capitalization_quirks: z.string(),
    punctuation_quirks: z.string(),
  }),
  vocabulary: z.object({
    signature_phrases: z.array(z.string()),
    banned_words: z.array(z.string()),
  }),
  opinions_and_stances: z.array(z.string()),
  story_patterns: z.array(z.string()),
  cta_style: z.string(),
  topics: z.array(z.string()),
});

export type VoiceSpec = z.infer<typeof voiceSpecSchema>;

/** Normalizes for verbatim comparison: curly quotes, case, whitespace runs. */
function normalize(text: string): string {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Drops hook examples and signature phrases that aren't verbatim substrings
 * of the source posts (the model must quote, never invent — SPEC §6.2).
 * Hooks left with no surviving example are removed entirely.
 */
export function enforceVerbatim(spec: VoiceSpec, postTexts: string[]): VoiceSpec {
  const haystack = postTexts.map(normalize);
  const isVerbatim = (quote: string) => {
    const needle = normalize(quote);
    return needle.length > 0 && haystack.some((post) => post.includes(needle));
  };
  return {
    ...spec,
    hooks: spec.hooks
      .map((hook) => ({
        ...hook,
        examples: hook.examples.filter(isVerbatim),
      }))
      .filter((hook) => hook.examples.length > 0),
    vocabulary: {
      ...spec.vocabulary,
      signature_phrases: spec.vocabulary.signature_phrases.filter(isVerbatim),
    },
  };
}

/**
 * Merges the tone quiz into an extracted spec: "never use" answers join the
 * banned list (deduped, case-insensitive) and quiz opinions join
 * opinions_and_stances. The global AI-tell blacklist is NOT copied in — it
 * applies to every client at critique time and stays admin-editable.
 */
export function mergeQuizIntoSpec(
  spec: VoiceSpec,
  quiz: ToneQuiz | null,
): VoiceSpec {
  if (!quiz) return spec;
  const dedupe = (values: string[]) => {
    const seen = new Set<string>();
    return values.filter((value) => {
      const key = normalize(value);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  return {
    ...spec,
    vocabulary: {
      ...spec.vocabulary,
      banned_words: dedupe([
        ...spec.vocabulary.banned_words,
        ...parseBannedPhrases(quiz.neverUse),
      ]),
    },
    opinions_and_stances: dedupe([
      ...spec.opinions_and_stances,
      ...(quiz.opinions
        ? quiz.opinions
            .split("\n")
            .map((opinion) => opinion.trim())
            .filter(Boolean)
        : []),
    ]),
  };
}

/**
 * Short human-readable traits for the summary card, e.g.
 * "short, punchy sentences · one-line paragraphs · no emojis".
 */
export function voiceSpecSummary(spec: VoiceSpec): string[] {
  const traits: string[] = [];

  const avg = spec.sentence_stats.avg_sentence_length_words;
  traits.push(
    avg < 10
      ? "short, punchy sentences"
      : avg > 16
        ? "long, flowing sentences"
        : "mixed sentence lengths",
  );

  traits.push(
    {
      one_line: "one-line paragraphs",
      blocks: "block paragraphs",
      mixed: "mixed paragraph style",
    }[spec.sentence_stats.paragraph_style],
  );

  const emojiPolicy = spec.formatting.emoji_policy.toLowerCase();
  if (/never|none|no emojis?/.test(emojiPolicy)) {
    traits.push("no emojis");
  } else if (spec.formatting.observed_emojis.length > 0) {
    traits.push(`emojis: ${spec.formatting.observed_emojis.slice(0, 3).join(" ")}`);
  }

  if (spec.opinions_and_stances.length >= 3) traits.push("opinionated");
  if (spec.topics.length > 0) {
    traits.push(`writes about ${spec.topics.slice(0, 3).join(", ")}`);
  }
  if (spec.vocabulary.banned_words.length > 0) {
    traits.push(`${spec.vocabulary.banned_words.length} banned words`);
  }

  return traits;
}

/** Static extractor instructions — stable across clients, so cacheable. */
export const EXTRACTOR_SYSTEM = `You analyze a LinkedIn creator's past posts and produce a JSON voice specification used to ghostwrite in their exact voice.

Rules:
- Base every field ONLY on evidence in the provided posts and tone-quiz answers. Do not flatter, generalize, or invent.
- hooks[].examples and vocabulary.signature_phrases MUST be verbatim substrings copied character-for-character from the posts. Never paraphrase. Give 2-3 examples per hook pattern, from different posts where possible.
- sentence_stats: count sentence lengths in words across all posts. short = under 8 words, medium = 8-17, long = 18 or more. Percentages are integers summing to roughly 100.
- paragraph_style: "one_line" if posts are mostly single-line paragraphs, "blocks" if multi-sentence paragraphs, else "mixed".
- formatting: describe observed habits concretely (e.g. "blank line between every paragraph", "numbered lists for steps", "no emojis except in CTAs").
- vocabulary.banned_words: words/phrases this client visibly avoids or that clash with their register (the per-client quiz list is merged in separately).
- opinions_and_stances: stated or strongly implied positions, one per entry.
- story_patterns: how they structure stories (e.g. "first-person anecdote then lesson", "contrarian take backed by a number").
- cta_style: how their posts end, in one sentence.
- topics: recurring themes, short noun phrases.`;

/** Builds the user prompt for the extractor pass. */
export function buildExtractorPrompt(
  postTexts: string[],
  quiz: ToneQuiz | null,
): string {
  const quizBlock = quiz
    ? [
        "TONE QUIZ ANSWERS:",
        quiz.opinions && `- Opinions they hold: ${quiz.opinions}`,
        quiz.neverUse && `- Would never say: ${quiz.neverUse}`,
        quiz.sentenceStyle && `- Sentence style: ${quiz.sentenceStyle}`,
        quiz.emojiPolicy &&
          `- Emoji policy: ${quiz.emojiPolicy}${quiz.emojiWhich ? ` (${quiz.emojiWhich})` : ""}`,
        quiz.postEndings && `- Posts usually end with: ${quiz.postEndings}`,
      ]
        .filter(Boolean)
        .join("\n")
    : "TONE QUIZ ANSWERS: none provided.";

  const postsBlock = postTexts
    .map((text, i) => `POST ${i + 1}:\n${text}`)
    .join("\n\n---\n\n");

  return `${quizBlock}\n\nPAST POSTS (${postTexts.length}):\n\n${postsBlock}`;
}
