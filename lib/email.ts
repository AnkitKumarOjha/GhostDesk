import { and, eq, gte } from "drizzle-orm";
import { Resend } from "resend";
import { getDb } from "@/db";
import { events } from "@/db/schema";
import { logEvent } from "@/lib/events";

const FROM = process.env.EMAIL_FROM ?? "GhostDesk <onboarding@resend.dev>";

export const DEFAULT_EMAIL_DAILY_CAP = 100;

/** Per-workspace daily send cap (SPEC §8); EMAIL_DAILY_CAP overrides. */
export function emailDailyCap(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.EMAIL_DAILY_CAP);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed)
    : DEFAULT_EMAIL_DAILY_CAP;
}

export type SendEmailResult = { sent: boolean; error?: string };

async function sentTodayCount(workspaceId: string): Promise<number> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  return getDb().$count(
    events,
    and(
      eq(events.workspaceId, workspaceId),
      eq(events.name, "email_sent"),
      gte(events.createdAt, startOfDay),
    ),
  );
}

/**
 * All outbound email goes through here. A missing key degrades gracefully
 * (callers surface the copy-link fallback), and each workspace is capped at
 * emailDailyCap() sends per UTC day — counted via email_sent events, so the
 * cap survives serverless instance churn.
 */
export async function sendEmail(opts: {
  to: string;
  subject: string;
  text: string;
  /** Branded HTML body (D4.3); clients fall back to `text` when absent. */
  html?: string;
  /** Enables the per-workspace daily cap; pass everywhere it's known. */
  workspaceId?: string | null;
  /** What kind of email, for the email_sent event (e.g. "approval_link"). */
  kind?: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("sendEmail skipped: RESEND_API_KEY not set");
    return { sent: false, error: "email-not-configured" };
  }

  if (opts.workspaceId) {
    const sentToday = await sentTodayCount(opts.workspaceId);
    if (sentToday >= emailDailyCap()) {
      console.warn(
        `sendEmail blocked: workspace ${opts.workspaceId} hit the daily cap (${sentToday})`,
      );
      return { sent: false, error: "daily-cap" };
    }
  }

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: FROM,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      ...(opts.html ? { html: opts.html } : {}),
    });
    if (error) {
      console.error("sendEmail failed:", error.message);
      return { sent: false, error: error.message };
    }
    if (opts.workspaceId) {
      await logEvent("email_sent", {
        workspaceId: opts.workspaceId,
        meta: { kind: opts.kind ?? "other" },
      });
    }
    return { sent: true };
  } catch (error) {
    console.error("sendEmail threw:", error);
    return { sent: false, error: "send-failed" };
  }
}
