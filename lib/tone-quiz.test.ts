import { describe, expect, it } from "vitest";
import { buildToneQuiz, parseBannedPhrases } from "./tone-quiz";

describe("parseBannedPhrases", () => {
  it("splits on newlines, commas, and semicolons and trims", () => {
    expect(parseBannedPhrases("synergy, game-changer\nunlock; delve")).toEqual([
      "synergy",
      "game-changer",
      "unlock",
      "delve",
    ]);
  });

  it("dedupes case-insensitively, keeping the first casing", () => {
    expect(parseBannedPhrases("Delve, delve, DELVE, tapestry")).toEqual([
      "Delve",
      "tapestry",
    ]);
  });

  it("keeps multi-word phrases intact", () => {
    expect(parseBannedPhrases("in today's fast-paced world\nlet that sink in")).toEqual([
      "in today's fast-paced world",
      "let that sink in",
    ]);
  });

  it("returns an empty list for null, undefined, or blank input", () => {
    expect(parseBannedPhrases(null)).toEqual([]);
    expect(parseBannedPhrases(undefined)).toEqual([]);
    expect(parseBannedPhrases("  ,\n; ")).toEqual([]);
  });
});

describe("buildToneQuiz", () => {
  it("returns null when every answer is empty", () => {
    expect(
      buildToneQuiz({
        opinions: null,
        neverUse: null,
        sentenceStyle: null,
        emojiPolicy: null,
        emojiWhich: null,
        postEndings: null,
      }),
    ).toBeNull();
  });

  it("keeps a partially answered quiz", () => {
    expect(
      buildToneQuiz({
        opinions: null,
        neverUse: "synergy",
        sentenceStyle: "punchy",
        emojiPolicy: null,
        emojiWhich: null,
        postEndings: null,
      }),
    ).toEqual({
      opinions: null,
      neverUse: "synergy",
      sentenceStyle: "punchy",
      emojiPolicy: null,
      emojiWhich: null,
      postEndings: null,
    });
  });
});
