import { describe, expect, it } from "vitest";
import {
  buildExtractorPrompt,
  enforceVerbatim,
  mergeQuizIntoSpec,
  voiceSpecSchema,
  type VoiceSpec,
} from "./voice-spec";
import type { ToneQuiz } from "./tone-quiz";

export function specFixture(overrides: Partial<VoiceSpec> = {}): VoiceSpec {
  return {
    sentence_stats: {
      avg_sentence_length_words: 11,
      length_distribution: { short_pct: 40, medium_pct: 40, long_pct: 20 },
      paragraph_style: "blocks",
    },
    hooks: [
      {
        pattern: "contrarian opener",
        examples: ["Everyone tells you to post daily. They're wrong."],
      },
    ],
    formatting: {
      line_break_habits: "blank line between paragraphs",
      list_usage: "rare, numbered when used",
      emoji_policy: "never",
      observed_emojis: [],
      capitalization_quirks: "none",
      punctuation_quirks: "frequent ellipses",
    },
    vocabulary: {
      signature_phrases: ["here's the thing"],
      banned_words: ["synergy"],
    },
    opinions_and_stances: ["Cold outreach is dead."],
    story_patterns: ["first-person anecdote, then lesson"],
    cta_style: "ends with a direct question",
    topics: ["sales", "founder life"],
    ...overrides,
  };
}

const quiz: ToneQuiz = {
  opinions: "Pricing is too low everywhere.\nMost advice is recycled.",
  neverUse: "rockstar, Synergy",
  sentenceStyle: "punchy",
  emojiPolicy: "never",
  emojiWhich: null,
  postEndings: "question",
};

describe("voiceSpecSchema", () => {
  it("accepts a complete spec", () => {
    expect(voiceSpecSchema.safeParse(specFixture()).success).toBe(true);
  });

  it("rejects a spec missing a §4.6 field", () => {
    const incomplete: Partial<VoiceSpec> = specFixture();
    delete incomplete.cta_style;
    expect(voiceSpecSchema.safeParse(incomplete).success).toBe(false);
  });
});

describe("enforceVerbatim", () => {
  const posts = [
    "Everyone tells you to post daily. They're wrong.\n\nHere's the thing — volume without voice is noise.",
    "I doubled my rates last year. Nobody left.",
  ];

  it("keeps quotes that appear in the posts, tolerating curly quotes and whitespace", () => {
    const spec = specFixture({
      hooks: [
        {
          pattern: "contrarian opener",
          examples: ["Everyone tells you to post daily. They’re wrong."],
        },
      ],
      vocabulary: {
        signature_phrases: ["Here's   the thing"],
        banned_words: [],
      },
    });
    const result = enforceVerbatim(spec, posts);
    expect(result.hooks).toHaveLength(1);
    expect(result.vocabulary.signature_phrases).toHaveLength(1);
  });

  it("drops invented examples and removes hooks left with none", () => {
    const spec = specFixture({
      hooks: [
        {
          pattern: "bold claim",
          examples: ["This sentence was never written by the client."],
        },
        {
          pattern: "contrarian opener",
          examples: [
            "Everyone tells you to post daily. They're wrong.",
            "Also invented out of thin air.",
          ],
        },
      ],
      vocabulary: {
        signature_phrases: ["completely made up phrase"],
        banned_words: ["synergy"],
      },
    });
    const result = enforceVerbatim(spec, posts);
    expect(result.hooks).toHaveLength(1);
    expect(result.hooks[0].pattern).toBe("contrarian opener");
    expect(result.hooks[0].examples).toHaveLength(1);
    expect(result.vocabulary.signature_phrases).toEqual([]);
    // banned_words are not quotes; they pass through untouched.
    expect(result.vocabulary.banned_words).toEqual(["synergy"]);
  });
});

describe("mergeQuizIntoSpec", () => {
  it("merges never-use phrases and opinions, deduped case-insensitively", () => {
    const result = mergeQuizIntoSpec(specFixture(), quiz);
    expect(result.vocabulary.banned_words).toEqual([
      "synergy",
      "rockstar",
    ]);
    expect(result.opinions_and_stances).toEqual([
      "Cold outreach is dead.",
      "Pricing is too low everywhere.",
      "Most advice is recycled.",
    ]);
  });

  it("returns the spec unchanged without a quiz", () => {
    const spec = specFixture();
    expect(mergeQuizIntoSpec(spec, null)).toEqual(spec);
  });
});

describe("buildExtractorPrompt", () => {
  it("numbers posts and includes quiz answers", () => {
    const prompt = buildExtractorPrompt(["post a", "post b"], quiz);
    expect(prompt).toContain("POST 1:\npost a");
    expect(prompt).toContain("POST 2:\npost b");
    expect(prompt).toContain("Would never say: rockstar, Synergy");
    expect(prompt).toContain("PAST POSTS (2)");
  });

  it("notes when no quiz exists", () => {
    expect(buildExtractorPrompt(["post"], null)).toContain(
      "TONE QUIZ ANSWERS: none provided.",
    );
  });
});
