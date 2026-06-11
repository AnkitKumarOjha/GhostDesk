import { describe, expect, it } from "vitest";
import {
  canDragTo,
  isPostStatus,
  POST_STATUSES,
} from "./post-status";

describe("POST_STATUSES", () => {
  it("matches SPEC §4.2 order", () => {
    expect(POST_STATUSES).toEqual([
      "idea",
      "draft",
      "in_review",
      "approved",
      "published",
    ]);
  });
});

describe("isPostStatus", () => {
  it("accepts every valid status", () => {
    for (const status of POST_STATUSES) {
      expect(isPostStatus(status)).toBe(true);
    }
  });

  it("rejects invalid values", () => {
    expect(isPostStatus("deleted")).toBe(false);
    expect(isPostStatus("")).toBe(false);
    expect(isPostStatus(null)).toBe(false);
    expect(isPostStatus(42)).toBe(false);
  });
});

describe("canDragTo", () => {
  it("allows forward moves", () => {
    expect(canDragTo("idea", "draft")).toBe(true);
    expect(canDragTo("draft", "in_review")).toBe(true);
    expect(canDragTo("in_review", "approved")).toBe(true);
  });

  it("allows backward moves", () => {
    expect(canDragTo("approved", "draft")).toBe(true);
    expect(canDragTo("in_review", "idea")).toBe(true);
  });

  it("rejects no-op moves", () => {
    for (const status of POST_STATUSES) {
      expect(canDragTo(status, status)).toBe(false);
    }
  });

  it("rejects dragging into published (manual publish only)", () => {
    expect(canDragTo("approved", "published")).toBe(false);
    expect(canDragTo("idea", "published")).toBe(false);
  });

  it("allows dragging out of published", () => {
    expect(canDragTo("published", "approved")).toBe(true);
  });
});
