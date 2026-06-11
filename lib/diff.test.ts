import { describe, expect, it } from "vitest";
import { diffWords, hasChanges } from "./diff";

function reconstructBefore(segments: ReturnType<typeof diffWords>): string {
  return segments
    .filter((s) => s.type !== "add")
    .map((s) => s.text)
    .join("");
}

function reconstructAfter(segments: ReturnType<typeof diffWords>): string {
  return segments
    .filter((s) => s.type !== "remove")
    .map((s) => s.text)
    .join("");
}

describe("diffWords", () => {
  it("marks everything equal when unchanged", () => {
    const segs = diffWords("hello world", "hello world");
    expect(segs.every((s) => s.type === "equal")).toBe(true);
    expect(reconstructBefore(segs)).toBe("hello world");
    expect(reconstructAfter(segs)).toBe("hello world");
  });

  it("detects an added word", () => {
    const segs = diffWords("I ship fast", "I ship really fast");
    expect(segs.some((s) => s.type === "add" && s.text.includes("really"))).toBe(
      true,
    );
    expect(reconstructBefore(segs)).toBe("I ship fast");
    expect(reconstructAfter(segs)).toBe("I ship really fast");
  });

  it("detects a removed word", () => {
    const segs = diffWords("this is very good", "this is good");
    expect(segs.some((s) => s.type === "remove")).toBe(true);
    expect(reconstructBefore(segs)).toBe("this is very good");
    expect(reconstructAfter(segs)).toBe("this is good");
  });

  it("handles a replacement (remove + add)", () => {
    const segs = diffWords("we love emojis", "we hate emojis");
    expect(segs.some((s) => s.type === "remove" && s.text.includes("love"))).toBe(
      true,
    );
    expect(segs.some((s) => s.type === "add" && s.text.includes("hate"))).toBe(
      true,
    );
  });

  it("preserves line breaks in reconstruction", () => {
    const before = "Hook line.\n\nBody.";
    const after = "Hook line.\n\nBody text.";
    const segs = diffWords(before, after);
    expect(reconstructBefore(segs)).toBe(before);
    expect(reconstructAfter(segs)).toBe(after);
  });

  it("coalesces adjacent same-type segments", () => {
    const segs = diffWords("", "brand new sentence here");
    // All additions should merge into a single add segment.
    expect(segs.filter((s) => s.type === "add")).toHaveLength(1);
  });

  it("handles empty before (all added)", () => {
    const segs = diffWords("", "fresh content");
    expect(reconstructAfter(segs)).toBe("fresh content");
    expect(reconstructBefore(segs)).toBe("");
  });

  it("handles empty after (all removed)", () => {
    const segs = diffWords("old content", "");
    expect(reconstructBefore(segs)).toBe("old content");
    expect(reconstructAfter(segs)).toBe("");
  });

  it("always reconstructs both sides exactly (paragraph rewrite)", () => {
    const before = "First take on the idea.\nKept it short.\nThoughts?";
    const after =
      "A sharper first take on the idea.\nStill short, punchier.\nWhat do you think?";
    const segs = diffWords(before, after);
    expect(reconstructBefore(segs)).toBe(before);
    expect(reconstructAfter(segs)).toBe(after);
  });
});

describe("hasChanges", () => {
  it("is false when identical", () => {
    expect(hasChanges("same", "same")).toBe(false);
  });
  it("is true when different", () => {
    expect(hasChanges("a", "b")).toBe(true);
  });
});
