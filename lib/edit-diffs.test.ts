import { describe, expect, it } from "vitest";
import { diffWords } from "./diff";
import { changedCharsRatio, renderRawDiff } from "./edit-diffs";

describe("renderRawDiff", () => {
  it("renders deletions as [-..-] and insertions as {+..+}", () => {
    const segments = diffWords("I am thrilled to share", "I want to share");
    const raw = renderRawDiff(segments);
    expect(raw).toContain("[-am thrilled-]");
    expect(raw).toContain("{+want+}");
    expect(raw).toContain("to share");
  });

  it("renders identical text unchanged", () => {
    expect(renderRawDiff(diffWords("same text", "same text"))).toBe("same text");
  });

  it("preserves line breaks in the equal parts", () => {
    const raw = renderRawDiff(diffWords("a\n\nb", "a\n\nc"));
    expect(raw).toBe("a\n\n[-b-]{+c+}");
  });
});

describe("changedCharsRatio", () => {
  it("is 0 for identical text and grows with edits", () => {
    expect(changedCharsRatio(diffWords("abc def", "abc def"), 7)).toBe(0);
    const half = changedCharsRatio(diffWords("abcd efgh", "abcd wxyz"), 9);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(1);
  });

  it("handles a full rewrite and a zero-length draft", () => {
    expect(
      changedCharsRatio(diffWords("old", "completely new text"), 3),
    ).toBeGreaterThan(1);
    expect(changedCharsRatio([], 0)).toBe(0);
  });
});
