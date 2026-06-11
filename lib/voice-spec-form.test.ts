import { describe, expect, it } from "vitest";
import { voiceSpecFromForm } from "./voice-spec-form";
import { voiceSpecSummary } from "./voice-spec";
import { specFixture } from "./voice-spec.test";

function formFixture(overrides: Record<string, string> = {}): FormData {
  const formData = new FormData();
  const base: Record<string, string> = {
    avgSentenceLength: "9.5",
    shortPct: "50",
    mediumPct: "30",
    longPct: "20",
    paragraphStyle: "one_line",
    hookPattern0: "contrarian opener",
    hookExamples0: "Everyone is wrong about this.\nStop posting daily.",
    lineBreakHabits: "blank line between paragraphs",
    listUsage: "rare",
    emojiPolicy: "never",
    observedEmojis: "",
    capitalizationQuirks: "none",
    punctuationQuirks: "ellipses",
    signaturePhrases: "here's the thing",
    bannedWords: "synergy\nrockstar",
    opinions: "Cold outreach is dead.",
    storyPatterns: "anecdote then lesson",
    ctaStyle: "direct question",
    topics: "sales\nfounder life",
  };
  for (const [key, value] of Object.entries({ ...base, ...overrides })) {
    formData.set(key, value);
  }
  return formData;
}

describe("voiceSpecFromForm", () => {
  it("parses a complete form into a valid spec", () => {
    const spec = voiceSpecFromForm(formFixture());
    expect(spec).not.toBeNull();
    expect(spec!.sentence_stats.avg_sentence_length_words).toBe(9.5);
    expect(spec!.hooks).toEqual([
      {
        pattern: "contrarian opener",
        examples: ["Everyone is wrong about this.", "Stop posting daily."],
      },
    ]);
    expect(spec!.vocabulary.banned_words).toEqual(["synergy", "rockstar"]);
    expect(spec!.topics).toEqual(["sales", "founder life"]);
  });

  it("ignores hook slots missing a pattern or examples", () => {
    const spec = voiceSpecFromForm(
      formFixture({
        hookPattern1: "orphan pattern with no examples",
        hookExamples2: "orphan example with no pattern",
      }),
    );
    expect(spec!.hooks).toHaveLength(1);
  });

  it("rejects out-of-range percentages", () => {
    expect(voiceSpecFromForm(formFixture({ shortPct: "150" }))).toBeNull();
    expect(voiceSpecFromForm(formFixture({ shortPct: "abc" }))).toBeNull();
  });

  it("rejects an invalid paragraph style", () => {
    expect(voiceSpecFromForm(formFixture({ paragraphStyle: "zigzag" }))).toBeNull();
  });
});

describe("voiceSpecSummary", () => {
  it("describes a punchy, emoji-free, opinionated writer", () => {
    const summary = voiceSpecSummary(
      specFixture({
        sentence_stats: {
          avg_sentence_length_words: 8,
          length_distribution: { short_pct: 60, medium_pct: 30, long_pct: 10 },
          paragraph_style: "one_line",
        },
        opinions_and_stances: ["a", "b", "c"],
      }),
    );
    expect(summary).toContain("short, punchy sentences");
    expect(summary).toContain("one-line paragraphs");
    expect(summary).toContain("no emojis");
    expect(summary).toContain("opinionated");
    expect(summary.join(" ")).toContain("writes about sales, founder life");
  });

  it("describes long-form writers with observed emojis", () => {
    const summary = voiceSpecSummary(
      specFixture({
        sentence_stats: {
          avg_sentence_length_words: 19,
          length_distribution: { short_pct: 10, medium_pct: 30, long_pct: 60 },
          paragraph_style: "blocks",
        },
        formatting: {
          ...specFixture().formatting,
          emoji_policy: "rarely, only in CTAs",
          observed_emojis: ["👇", "🙏"],
        },
      }),
    );
    expect(summary).toContain("long, flowing sentences");
    expect(summary).toContain("block paragraphs");
    expect(summary).toContain("emojis: 👇 🙏");
  });
});
