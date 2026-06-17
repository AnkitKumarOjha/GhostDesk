import { describe, expect, it } from "vitest";
import { safeNextPath } from "./auth-callback";

describe("safeNextPath (open-redirect guard)", () => {
  it("allows local single-slash paths", () => {
    expect(safeNextPath("/app")).toBe("/app");
    expect(safeNextPath("/app/clients/123")).toBe("/app/clients/123");
    expect(safeNextPath("/auth/reset")).toBe("/auth/reset");
  });

  it("defaults to /app when missing or not a local path", () => {
    expect(safeNextPath(null)).toBe("/app");
    expect(safeNextPath("")).toBe("/app");
    expect(safeNextPath("app/clients")).toBe("/app");
  });

  it("rejects protocol-relative and absolute URLs (no open redirect)", () => {
    expect(safeNextPath("//evil.com")).toBe("/app");
    expect(safeNextPath("https://evil.com")).toBe("/app");
    expect(safeNextPath("http://evil.com/app")).toBe("/app");
    expect(safeNextPath("//evil.com/app")).toBe("/app");
  });
});
