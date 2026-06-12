import { describe, expect, it } from "vitest";
import { readableTextOn } from "./contrast";

describe("readableTextOn", () => {
  it("uses white text on dark accents", () => {
    expect(readableTextOn("#0a66c2")).toBe("#ffffff"); // LinkedIn blue
    expect(readableTextOn("#111111")).toBe("#ffffff");
  });

  it("uses near-black text on pale accents", () => {
    expect(readableTextOn("#ffe066")).toBe("#111111"); // pale yellow
    expect(readableTextOn("#ffffff")).toBe("#111111");
  });

  it("falls back to white for malformed values", () => {
    expect(readableTextOn("not-a-color")).toBe("#ffffff");
  });
});
