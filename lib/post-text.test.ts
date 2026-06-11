import { describe, expect, it } from "vitest";
import {
  copyPostText,
  countPostChars,
  LINKEDIN_CHAR_LIMIT,
  MOBILE_PREVIEW_CHAR_LIMIT,
  splitIntoParagraphs,
  truncateForMobilePreview,
} from "./post-text";

describe("copyPostText", () => {
  it("preserves \\n line breaks exactly", () => {
    const text = "Hook line.\n\nSecond paragraph.\nThird line.\n\nCTA?";
    expect(copyPostText(text)).toBe(text);
  });

  it("preserves multiple consecutive blank lines", () => {
    expect(copyPostText("a\n\n\nb")).toBe("a\n\n\nb");
  });

  it("normalizes CRLF to \\n", () => {
    expect(copyPostText("a\r\nb")).toBe("a\nb");
  });

  it("strips bold markers", () => {
    expect(copyPostText("This is **important** and __urgent__")).toBe(
      "This is important and urgent",
    );
  });

  it("strips italic markers", () => {
    expect(copyPostText("really *emphasized* word")).toBe(
      "really emphasized word",
    );
    expect(copyPostText("really _emphasized_ word")).toBe(
      "really emphasized word",
    );
  });

  it("keeps snake_case intact", () => {
    expect(copyPostText("use the approval_link_id field")).toBe(
      "use the approval_link_id field",
    );
  });

  it("converts markdown links to plain text", () => {
    expect(copyPostText("Read [this post](https://x.com/1)")).toBe(
      "Read this post (https://x.com/1)",
    );
  });

  it("strips heading markers", () => {
    expect(copyPostText("# Big title\nbody")).toBe("Big title\nbody");
  });

  it("strips inline code backticks", () => {
    expect(copyPostText("the `events` table")).toBe("the events table");
  });

  it("preserves emoji", () => {
    expect(copyPostText("Launch day 🚀")).toBe("Launch day 🚀");
  });

  it("trims trailing whitespace at the end only", () => {
    expect(copyPostText("a\nb\n\n")).toBe("a\nb");
  });

  it("keeps plain dashes and lists as-is", () => {
    const list = "What I learned:\n- ship fast\n- talk to users";
    expect(copyPostText(list)).toBe(list);
  });
});

describe("countPostChars", () => {
  it("counts plain text", () => {
    expect(countPostChars("hello")).toBe(5);
  });

  it("counts line breaks", () => {
    expect(countPostChars("a\nb")).toBe(3);
  });

  it("counts emoji as single code points", () => {
    expect(countPostChars("🚀🚀")).toBe(2);
  });

  it("exposes LinkedIn's 3000 limit", () => {
    expect(LINKEDIN_CHAR_LIMIT).toBe(3000);
  });
});

describe("splitIntoParagraphs", () => {
  it("splits on blank lines", () => {
    expect(splitIntoParagraphs("Hook.\n\nBody text.\n\nCTA?")).toEqual([
      "Hook.",
      "Body text.",
      "CTA?",
    ]);
  });

  it("falls back to single lines for one-line-per-sentence posts", () => {
    expect(splitIntoParagraphs("One.\nTwo.\nThree.")).toEqual([
      "One.",
      "Two.",
      "Three.",
    ]);
  });

  it("ignores extra blank lines and whitespace", () => {
    expect(splitIntoParagraphs("a\n\n\n\n  b  \n\nc")).toEqual(["a", "b", "c"]);
  });

  it("handles a single paragraph", () => {
    expect(splitIntoParagraphs("Just one block.")).toEqual([
      "Just one block.",
    ]);
  });
});

describe("truncateForMobilePreview", () => {
  it("leaves short text untouched", () => {
    const result = truncateForMobilePreview("Short post.");
    expect(result.text).toBe("Short post.");
    expect(result.isTruncated).toBe(false);
  });

  it("cuts to the first 3 lines", () => {
    const result = truncateForMobilePreview("one\ntwo\nthree\nfour");
    expect(result.text).toBe("one\ntwo\nthree");
    expect(result.isTruncated).toBe(true);
  });

  it("cuts at the char limit", () => {
    const long = "x".repeat(MOBILE_PREVIEW_CHAR_LIMIT + 50);
    const result = truncateForMobilePreview(long);
    expect(countPostChars(result.text)).toBeLessThanOrEqual(
      MOBILE_PREVIEW_CHAR_LIMIT,
    );
    expect(result.isTruncated).toBe(true);
  });

  it("applies whichever limit cuts first", () => {
    const threeLongLines = `${"a".repeat(100)}\n${"b".repeat(100)}\nc`;
    const result = truncateForMobilePreview(threeLongLines);
    expect(countPostChars(result.text)).toBeLessThanOrEqual(
      MOBILE_PREVIEW_CHAR_LIMIT,
    );
    expect(result.isTruncated).toBe(true);
  });

  it("preserves line breaks within the kept text", () => {
    const result = truncateForMobilePreview("one\ntwo");
    expect(result.text).toBe("one\ntwo");
    expect(result.isTruncated).toBe(false);
  });
});
