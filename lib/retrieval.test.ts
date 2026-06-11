import { describe, expect, it } from "vitest";
import { cosineSimilarity, rankBySimilarity } from "./retrieval";

describe("cosineSimilarity", () => {
  it("is 1 for identical vectors", () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
  });

  it("is 1 for parallel vectors regardless of magnitude", () => {
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
  });

  it("is 0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it("is -1 for opposite vectors", () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
  });

  it("returns 0 for mismatched lengths, empty, or zero vectors", () => {
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0);
  });
});

describe("rankBySimilarity", () => {
  const items = [
    { text: "about sales", embedding: [1, 0, 0] },
    { text: "about product", embedding: [0, 1, 0] },
    { text: "about hiring", embedding: [0, 0, 1] },
    { text: "sales adjacent", embedding: [0.9, 0.1, 0] },
    { text: "no embedding", embedding: null },
  ];

  it("returns the top 3 most similar by default, in order", () => {
    const result = rankBySimilarity([1, 0, 0], items);
    expect(result.map((item) => item.text)).toEqual([
      "about sales",
      "sales adjacent",
      // remaining items tie at 0; stable order keeps the earlier one
      "about product",
    ]);
  });

  it("ranks items without embeddings last", () => {
    const result = rankBySimilarity([1, 0, 0], items, items.length);
    expect(result[result.length - 1].text).toBe("no embedding");
  });

  it("respects a custom k and short item lists", () => {
    expect(rankBySimilarity([1, 0, 0], items, 1)).toHaveLength(1);
    expect(rankBySimilarity([1, 0, 0], items.slice(0, 2), 5)).toHaveLength(2);
  });
});
