import { getDb } from "@/db";
import { events } from "@/db/schema";

// Event names per SPEC §4.16. Parameters go in `meta`.
export const EVENT_NAMES = [
  "signup",
  "onboarding_step_completed",
  "client_created",
  "voice_posts_added",
  "voice_spec_created",
  "voice_spec_edited",
  "draft_generated",
  "voice_check_run",
  "approval_link_sent", // ACTIVATION
  "approval_nudge_sent",
  "approval_decided",
  "edits_per_draft",
  "post_published",
  "metrics_entered",
  "report_generated",
  "plan_changed",
  "churn_reason",
  // Not in the §4.16 list: per-call token usage logging required by SPEC §6.1.
  "ai_call",
  // Not in the §4.16 list: powers the per-workspace daily email cap (SPEC §8).
  "email_sent",
  // Milestone D — landing + billing analytics.
  "landing_view",
  "section_view",
  "cta_click",
  "checkout_start",
  "subscription_activated",
  "payment_failed",
  "lead_created",
  // Support chat (Task 3).
  "chat_started",
  "chat_message_sent",
  "chat_admin_replied",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

/**
 * Writes an instrumentation event. Never throws: analytics must not break
 * the user-facing mutation that triggered it.
 */
export async function logEvent(
  name: EventName,
  opts: { workspaceId?: string | null; meta?: Record<string, unknown> } = {},
) {
  try {
    await getDb()
      .insert(events)
      .values({
        name,
        workspaceId: opts.workspaceId ?? null,
        meta: opts.meta ?? null,
      });
  } catch (error) {
    console.error(`logEvent(${name}) failed:`, error);
  }
}
