import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_DAILY_CAP, emailDailyCap } from "./email";

describe("emailDailyCap", () => {
  it("defaults to 100 and accepts a positive integer override", () => {
    expect(emailDailyCap({})).toBe(DEFAULT_EMAIL_DAILY_CAP);
    expect(emailDailyCap({ EMAIL_DAILY_CAP: "25" })).toBe(25);
    expect(emailDailyCap({ EMAIL_DAILY_CAP: "25.9" })).toBe(25);
  });

  it("rejects junk and non-positive values", () => {
    expect(emailDailyCap({ EMAIL_DAILY_CAP: "lots" })).toBe(
      DEFAULT_EMAIL_DAILY_CAP,
    );
    expect(emailDailyCap({ EMAIL_DAILY_CAP: "0" })).toBe(
      DEFAULT_EMAIL_DAILY_CAP,
    );
    expect(emailDailyCap({ EMAIL_DAILY_CAP: "-5" })).toBe(
      DEFAULT_EMAIL_DAILY_CAP,
    );
  });
});

function collectSources(dir: string): { path: string; source: string }[] {
  const files: { path: string; source: string }[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      files.push(...collectSources(path));
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      files.push({ path, source: readFileSync(path, "utf8") });
    }
  }
  return files;
}

const root = join(__dirname, "..");
const sources = [
  ...collectSources(join(root, "app")),
  ...collectSources(join(root, "lib")),
];

describe("email cap wiring (SPEC §8)", () => {
  it("every sendEmail call site passes a workspaceId", () => {
    for (const { path, source } of sources) {
      if (path.endsWith(`lib${path.includes("\\") ? "\\" : "/"}email.ts`)) {
        continue;
      }
      const calls = source.split("sendEmail({").slice(1);
      for (const call of calls) {
        expect(
          call.slice(0, 300),
          `sendEmail call in ${path} must pass workspaceId for the daily cap`,
        ).toContain("workspaceId");
      }
    }
  });
});

describe("tokens never appear in log lines (SPEC §8)", () => {
  it("no console call interpolates a raw token or approval URL", () => {
    for (const { path, source } of sources) {
      for (const line of source.split("\n")) {
        if (!/console\.(log|warn|error|info)/.test(line)) continue;
        expect(
          /\$\{token|\btoken\)|link\.token|approvalUrl|shareToken/.test(line),
          `possible token in log line in ${path}: ${line.trim()}`,
        ).toBe(false);
      }
    }
  });
});
