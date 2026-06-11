import { describe, expect, it } from "vitest";
import { highlightExcerpts } from "./voice-check";

describe("highlightExcerpts", () => {
  const text = "We delve into data.\n\nIt is seamless and robust.";

  it("flags each excerpt in place and keeps surrounding text", () => {
    const segments = highlightExcerpts(text, [
      { excerpt: "delve", why: "banned" },
      { excerpt: "seamless", why: "banned" },
    ]);
    expect(segments.map((segment) => segment.text).join("")).toBe(text);
    const flagged = segments.filter((segment) => segment.flagged);
    expect(flagged.map((segment) => segment.text)).toEqual([
      "delve",
      "seamless",
    ]);
    expect(flagged[0].why).toBe("banned");
  });

  it("matches case-insensitively and strips context ellipses", () => {
    const segments = highlightExcerpts("So Seamless it hurts.", [
      { excerpt: "…seamless…", why: "w" },
    ]);
    expect(segments.find((segment) => segment.flagged)?.text).toBe("Seamless");
  });

  it("skips excerpts that no longer appear and overlapping ranges", () => {
    const segments = highlightExcerpts("plain text only", [
      { excerpt: "not present anymore", why: "w" },
    ]);
    expect(segments).toEqual([{ text: "plain text only", flagged: false }]);

    const overlapping = highlightExcerpts("one two three", [
      { excerpt: "one two", why: "first" },
      { excerpt: "two three", why: "second" },
    ]);
    expect(overlapping.filter((segment) => segment.flagged)).toHaveLength(1);
  });

  it("returns a single unflagged segment for no flags", () => {
    expect(highlightExcerpts("hello", [])).toEqual([
      { text: "hello", flagged: false },
    ]);
  });
});
