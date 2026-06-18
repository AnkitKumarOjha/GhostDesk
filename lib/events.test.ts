import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENT_NAMES } from "./events";

describe("EVENT_NAMES", () => {
  it("matches the SPEC §4.16 instrumentation list plus ai_call (§6.1 token logging)", () => {
    expect([...EVENT_NAMES]).toEqual([
      "signup",
      "onboarding_step_completed",
      "client_created",
      "voice_posts_added",
      "voice_spec_created",
      "voice_spec_edited",
      "draft_generated",
      "voice_check_run",
      "approval_link_sent",
      "approval_nudge_sent",
      "approval_decided",
      "edits_per_draft",
      "post_published",
      "metrics_entered",
      "report_generated",
      "plan_changed",
      "churn_reason",
      "ai_call",
      "email_sent",
      "landing_view",
      "section_view",
      "cta_click",
      "checkout_start",
      "subscription_activated",
      "payment_failed",
      "lead_created",
      "chat_started",
      "chat_message_sent",
      "chat_admin_replied",
    ]);
  });
});

// Milestone A wiring: these events must have a real call site in the app.
const MILESTONE_A_EVENTS = [
  "signup",
  "client_created",
  "approval_link_sent",
  "approval_nudge_sent",
  "approval_decided",
  "post_published",
] as const;

function collectSources(dir: string): string {
  let combined = "";
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      combined += collectSources(path);
    } else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) {
      combined += readFileSync(path, "utf8");
    }
  }
  return combined;
}

describe("Milestone A event wiring", () => {
  const root = join(__dirname, "..");
  const source = collectSources(join(root, "app")) + collectSources(root + "/lib");

  it.each(MILESTONE_A_EVENTS)("logEvent(\"%s\") is called somewhere", (name) => {
    expect(source).toContain(`logEvent("${name}"`);
  });
});

// Milestone B wiring (SPEC §4.16): voice engine events with their key params.
const MILESTONE_B_EVENTS = [
  "voice_posts_added",
  "voice_spec_created",
  "voice_spec_edited",
  "draft_generated",
  "voice_check_run",
  "edits_per_draft",
] as const;

describe("Milestone B event wiring", () => {
  const root = join(__dirname, "..");
  const source = collectSources(join(root, "app")) + collectSources(root + "/lib");

  it.each(MILESTONE_B_EVENTS)("logEvent(\"%s\") is called somewhere", (name) => {
    expect(source).toContain(`logEvent("${name}"`);
  });

  it("carries the SPEC-named parameters in event meta", () => {
    // voice_posts_added(count), voice_spec_edited(source),
    // draft_generated(variants, model), edits_per_draft(chars_changed_ratio).
    expect(source).toContain("count: chunks.length");
    expect(source).toContain('source: "human"');
    expect(source).toContain('source: "flywheel"');
    expect(source).toContain("variants,");
    expect(source).toContain("model: generated[0]?.model");
    expect(source).toContain("chars_changed_ratio:");
  });
});
