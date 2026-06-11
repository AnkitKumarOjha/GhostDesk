import { describe, expect, it } from "vitest";
import {
  countPostChars,
  LINKEDIN_CHAR_LIMIT,
  MOBILE_PREVIEW_CHAR_LIMIT,
  truncateForMobilePreview,
} from "./post-text";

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
