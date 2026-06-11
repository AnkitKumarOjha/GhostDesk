import { describe, expect, it } from "vitest";
import { splitBulkPosts } from "./voice-posts";

describe("splitBulkPosts", () => {
  it("splits posts on a line of three dashes", () => {
    expect(splitBulkPosts("post one\n---\npost two")).toEqual([
      "post one",
      "post two",
    ]);
  });

  it("treats text without a delimiter as a single post", () => {
    expect(splitBulkPosts("just one post\nwith two lines")).toEqual([
      "just one post\nwith two lines",
    ]);
  });

  it("preserves line breaks inside a post", () => {
    const post = "Hook line.\n\nBody paragraph.\n\nQuestion at the end?";
    expect(splitBulkPosts(`${post}\n---\nsecond`)).toEqual([post, "second"]);
  });

  it("handles longer dash runs, surrounding spaces, and CRLF", () => {
    expect(splitBulkPosts("a\r\n -----  \r\nb")).toEqual(["a", "b"]);
  });

  it("does not split on dashes inside a line of text", () => {
    expect(splitBulkPosts("we won --- big time")).toEqual([
      "we won --- big time",
    ]);
  });

  it("drops empty chunks from leading, trailing, or doubled delimiters", () => {
    expect(splitBulkPosts("---\na\n---\n---\nb\n---\n")).toEqual(["a", "b"]);
    expect(splitBulkPosts("   \n---\n  ")).toEqual([]);
  });
});
