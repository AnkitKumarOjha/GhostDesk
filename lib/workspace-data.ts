// Workspace data export + account deletion (SPEC §4.17). Export is the
// user's own data as JSON; deletion removes every row in FK-safe order.
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import {
  approvalLinks,
  approvals,
  clientPosts,
  clients,
  editDiffs,
  events,
  metrics,
  nudges,
  postComments,
  posts,
  reports,
  statusHistory,
  subscriptions,
  users,
  voiceSpecs,
  workspaces,
} from "@/db/schema";

async function workspaceGraphIds(workspaceId: string) {
  const db = getDb();
  const clientRows = await db.query.clients.findMany({
    where: eq(clients.workspaceId, workspaceId),
    columns: { id: true },
  });
  const clientIds = clientRows.map((row) => row.id);
  const postRows =
    clientIds.length > 0
      ? await db.query.posts.findMany({
          where: inArray(posts.clientId, clientIds),
          columns: { id: true },
        })
      : [];
  const postIds = postRows.map((row) => row.id);
  const linkRows =
    postIds.length > 0
      ? await db.query.approvalLinks.findMany({
          where: inArray(approvalLinks.postId, postIds),
          columns: { id: true },
        })
      : [];
  return { clientIds, postIds, linkIds: linkRows.map((row) => row.id) };
}

/**
 * Full JSON dump of one workspace. Approval-link and report share tokens are
 * REDACTED — they are live credentials, not user content.
 */
export async function exportWorkspaceData(workspaceId: string) {
  const db = getDb();
  const { clientIds, postIds, linkIds } = await workspaceGraphIds(workspaceId);

  const pick = async <T>(rows: Promise<T[]>): Promise<T[]> => rows;

  const workspace = await db.query.workspaces.findFirst({
    where: eq(workspaces.id, workspaceId),
  });

  const [
    clientRows,
    clientPostRows,
    voiceSpecRows,
    postRows,
    historyRows,
    linkRows,
    approvalRows,
    commentRows,
    nudgeRows,
    diffRows,
    metricRows,
    reportRows,
    subscriptionRows,
    eventRows,
  ] = await Promise.all([
    pick(db.query.clients.findMany({ where: eq(clients.workspaceId, workspaceId) })),
    clientIds.length
      ? pick(db.query.clientPosts.findMany({ where: inArray(clientPosts.clientId, clientIds) }))
      : [],
    clientIds.length
      ? pick(db.query.voiceSpecs.findMany({ where: inArray(voiceSpecs.clientId, clientIds) }))
      : [],
    clientIds.length
      ? pick(db.query.posts.findMany({ where: inArray(posts.clientId, clientIds) }))
      : [],
    postIds.length
      ? pick(db.query.statusHistory.findMany({ where: inArray(statusHistory.postId, postIds) }))
      : [],
    postIds.length
      ? pick(db.query.approvalLinks.findMany({ where: inArray(approvalLinks.postId, postIds) }))
      : [],
    postIds.length
      ? pick(db.query.approvals.findMany({ where: inArray(approvals.postId, postIds) }))
      : [],
    postIds.length
      ? pick(db.query.postComments.findMany({ where: inArray(postComments.postId, postIds) }))
      : [],
    linkIds.length
      ? pick(db.query.nudges.findMany({ where: inArray(nudges.approvalLinkId, linkIds) }))
      : [],
    clientIds.length
      ? pick(db.query.editDiffs.findMany({ where: inArray(editDiffs.clientId, clientIds) }))
      : [],
    postIds.length
      ? pick(db.query.metrics.findMany({ where: inArray(metrics.postId, postIds) }))
      : [],
    clientIds.length
      ? pick(db.query.reports.findMany({ where: inArray(reports.clientId, clientIds) }))
      : [],
    pick(db.query.subscriptions.findMany({ where: eq(subscriptions.workspaceId, workspaceId) })),
    pick(db.query.events.findMany({ where: eq(events.workspaceId, workspaceId) })),
  ]);

  return {
    exported_at: new Date().toISOString(),
    workspace,
    clients: clientRows,
    client_posts: clientPostRows,
    voice_specs: voiceSpecRows,
    posts: postRows,
    status_history: historyRows,
    approval_links: linkRows.map((link) => ({ ...link, token: "[redacted]" })),
    approvals: approvalRows,
    post_comments: commentRows,
    nudges: nudgeRows,
    edit_diffs: diffRows,
    metrics: metricRows,
    reports: reportRows.map((report) => ({
      ...report,
      shareToken: report.shareToken ? "[redacted]" : null,
    })),
    subscriptions: subscriptionRows,
    events: eventRows,
  };
}

/** Deletes every workspace row in FK order, then the workspace + user rows. */
export async function deleteWorkspaceData(
  workspaceId: string,
  userId: string,
): Promise<void> {
  const db = getDb();
  const { clientIds, postIds, linkIds } = await workspaceGraphIds(workspaceId);

  if (linkIds.length > 0) {
    await db.delete(nudges).where(inArray(nudges.approvalLinkId, linkIds));
  }
  if (postIds.length > 0) {
    await db.delete(postComments).where(inArray(postComments.postId, postIds));
    await db.delete(approvals).where(inArray(approvals.postId, postIds));
    await db
      .delete(approvalLinks)
      .where(inArray(approvalLinks.postId, postIds));
    await db.delete(metrics).where(inArray(metrics.postId, postIds));
    await db
      .delete(statusHistory)
      .where(inArray(statusHistory.postId, postIds));
  }
  if (clientIds.length > 0) {
    await db.delete(editDiffs).where(inArray(editDiffs.clientId, clientIds));
    await db.delete(reports).where(inArray(reports.clientId, clientIds));
    await db.delete(posts).where(inArray(posts.clientId, clientIds));
    await db
      .delete(voiceSpecs)
      .where(inArray(voiceSpecs.clientId, clientIds));
    await db
      .delete(clientPosts)
      .where(inArray(clientPosts.clientId, clientIds));
    await db.delete(clients).where(inArray(clients.id, clientIds));
  }
  await db
    .delete(subscriptions)
    .where(eq(subscriptions.workspaceId, workspaceId));
  await db.delete(events).where(eq(events.workspaceId, workspaceId));
  await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  await db.delete(users).where(eq(users.id, userId));
}
