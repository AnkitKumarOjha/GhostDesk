import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { approvalLinks, clients, nudges, posts, workspaces } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { renderEmail } from "@/lib/email-templates";
import { logEvent } from "@/lib/events";
import { createNotification } from "@/lib/notifications";
import { effectivePlanConfig } from "@/lib/plan";

// Reminders at 24h and 48h after send; never more than 2. (SPEC §4.11)
export const NUDGE_SCHEDULE_HOURS = [24, 48] as const;
export const MAX_NUDGES = 2;

/**
 * Pure scheduling decision: which nudge (1-based) is due now, or null.
 * The clock is injected so tests can prove a third nudge never fires.
 */
export function nudgeDue(opts: {
  linkCreatedAt: Date;
  nudgesSent: number;
  now: Date;
}): number | null {
  if (opts.nudgesSent >= MAX_NUDGES) return null;
  const threshold = NUDGE_SCHEDULE_HOURS[opts.nudgesSent];
  if (threshold === undefined) return null;
  const hoursElapsed =
    (opts.now.getTime() - opts.linkCreatedAt.getTime()) / 3_600_000;
  return hoursElapsed >= threshold ? opts.nudgesSent + 1 : null;
}

/**
 * Hourly sweep: finds in_review posts with active, nudge-enabled links and
 * sends any due reminders. Returns counts for the cron response.
 */
export async function runNudgeSweep(now: Date = new Date()) {
  const db = getDb();

  const candidates = await db
    .select({
      link: approvalLinks,
      post: posts,
      client: clients,
      workspace: workspaces,
    })
    .from(approvalLinks)
    .innerJoin(posts, eq(approvalLinks.postId, posts.id))
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .innerJoin(workspaces, eq(clients.workspaceId, workspaces.id))
    .where(
      and(
        eq(approvalLinks.status, "active"),
        eq(approvalLinks.nudgesEnabled, true),
        eq(clients.nudgesEnabled, true),
        eq(posts.status, "in_review"),
      ),
    );

  let sent = 0;
  if (candidates.length === 0) return { checked: 0, sent };

  const linkIds = candidates.map(({ link }) => link.id);
  const existingNudges = await db.query.nudges.findMany({
    where: inArray(nudges.approvalLinkId, linkIds),
  });
  const sentCountByLink = new Map<string, number>();
  for (const nudge of existingNudges) {
    sentCountByLink.set(
      nudge.approvalLinkId,
      (sentCountByLink.get(nudge.approvalLinkId) ?? 0) + 1,
    );
  }

  for (const { link, client, workspace } of candidates) {
    if (!client.email) continue;
    // Auto-nudges are a paid-plan feature — skip Free workspaces (plan-config).
    if (!effectivePlanConfig(workspace.plan, workspace.founding).autoNudges) {
      continue;
    }
    const due = nudgeDue({
      linkCreatedAt: link.createdAt,
      nudgesSent: sentCountByLink.get(link.id) ?? 0,
      now,
    });
    if (due === null) continue;

    const approvalUrl = `${process.env.APP_URL ?? "http://localhost:3000"}/approve/${link.token}`;
    const { html, text } = renderEmail({
      heading: "A post is waiting for your review",
      paragraphs: [
        `Hi ${client.name},`,
        `Just a gentle reminder — ${workspace.name} sent you a LinkedIn post to review and it's still waiting. No login needed.`,
      ],
      button: { label: "Review the post", url: approvalUrl },
    });
    const result = await sendEmail({
      to: client.email,
      workspaceId: workspace.id,
      kind: "nudge",
      subject: `Reminder: a post is waiting for your review`,
      text,
      html,
    });
    if (!result.sent) continue;

    await db.insert(nudges).values({ approvalLinkId: link.id, n: due });
    await logEvent("approval_nudge_sent", {
      workspaceId: workspace.id,
      meta: { post_id: link.postId, approval_link_id: link.id, n: due },
    });
    await createNotification({
      workspaceId: workspace.id,
      type: "nudge_sent",
      title: `Reminder ${due} sent to ${client.name}`,
      body: "Still waiting on their review.",
      href: `/app/posts/${link.postId}`,
    });
    sent += 1;
  }

  return { checked: candidates.length, sent };
}
