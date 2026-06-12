import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db";
import {
  approvalLinks,
  approvals,
  clients,
  nudges,
  posts,
} from "@/db/schema";
import { OnboardingChecklist } from "@/components/onboarding-checklist";
import { requireWorkspace } from "@/lib/auth";
import { hoursSince, toDateKey, weekDays } from "@/lib/calendar";

function postTitle(post: { currentText: string | null; brief: string | null }) {
  const source = post.currentText || post.brief || "Untitled";
  const firstLine = source.split("\n")[0];
  return firstLine.length > 90 ? `${firstLine.slice(0, 90)}…` : firstLine;
}

function Section({
  title,
  empty,
  children,
  count,
}: {
  title: string;
  empty: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">
        {title}
        {count > 0 && (
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {count}
          </span>
        )}
      </h2>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <div className="flex flex-col divide-y rounded-lg border">
          {children}
        </div>
      )}
    </section>
  );
}

export default async function DashboardPage() {
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const workspaceClients = await db.query.clients.findMany({
    where: eq(clients.workspaceId, workspace.id),
    orderBy: [asc(clients.createdAt)],
  });
  const clientIds = workspaceClients.map((client) => client.id);
  const nameByClient = new Map(
    workspaceClients.map((client) => [client.id, client.name]),
  );

  if (clientIds.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Needs attention</h1>
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Welcome to GhostDesk</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your first client to start drafting, sending approvals, and
            tracking what needs your attention.
          </p>
          <Link
            href="/app/clients/new"
            className="mt-4 inline-block font-medium underline"
          >
            Add a client →
          </Link>
        </div>
      </div>
    );
  }

  const allPosts = await db.query.posts.findMany({
    where: inArray(posts.clientId, clientIds),
    orderBy: [desc(posts.updatedAt)],
  });
  const postIds = allPosts.map((post) => post.id);

  // Latest approval decision per post (small volumes; resolve in JS).
  const allApprovals =
    postIds.length === 0
      ? []
      : await db.query.approvals.findMany({
          where: inArray(approvals.postId, postIds),
          orderBy: [desc(approvals.decidedAt)],
        });
  const latestApprovalByPost = new Map<string, (typeof allApprovals)[number]>();
  for (const approval of allApprovals) {
    if (!latestApprovalByPost.has(approval.postId)) {
      latestApprovalByPost.set(approval.postId, approval);
    }
  }

  // Active approval links + nudge counts for pending approvals.
  const activeLinks =
    postIds.length === 0
      ? []
      : await db.query.approvalLinks.findMany({
          where: and(
            inArray(approvalLinks.postId, postIds),
            eq(approvalLinks.status, "active"),
          ),
        });
  const linkIds = activeLinks.map((link) => link.id);
  const allNudges =
    linkIds.length === 0
      ? []
      : await db.query.nudges.findMany({
          where: inArray(nudges.approvalLinkId, linkIds),
        });
  const nudgeCountByLink = new Map<string, number>();
  for (const nudge of allNudges) {
    nudgeCountByLink.set(
      nudge.approvalLinkId,
      (nudgeCountByLink.get(nudge.approvalLinkId) ?? 0) + 1,
    );
  }
  const activeLinkByPost = new Map(
    activeLinks.map((link) => [link.postId, link]),
  );

  // Section 3: changes requested — latest decision is "changes", not re-sent.
  const changesRequested = allPosts.filter(
    (post) =>
      post.status !== "in_review" &&
      post.status !== "published" &&
      latestApprovalByPost.get(post.id)?.decision === "changes",
  );
  const changesRequestedIds = new Set(changesRequested.map((post) => post.id));

  // Section 1: drafts awaiting my edit (excluding changes-requested ones).
  const draftsAwaitingEdit = allPosts.filter(
    (post) => post.status === "draft" && !changesRequestedIds.has(post.id),
  );

  // Section 2: approvals pending, with hours waiting + nudge status.
  const approvalsPending = allPosts
    .filter((post) => post.status === "in_review")
    .map((post) => {
      const link = activeLinkByPost.get(post.id);
      const hoursWaiting = link ? hoursSince(link.createdAt) : null;
      const nudgeCount = link ? (nudgeCountByLink.get(link.id) ?? 0) : 0;
      return { post, hoursWaiting, nudgeCount };
    });

  // Section 4: due this week vs cadence target.
  const thisWeek = weekDays(new Date()).map(toDateKey);
  const weekSet = new Set(thisWeek);
  const cadenceRows = workspaceClients
    .filter(
      (client) => client.status === "active" && client.cadencePerWeek != null,
    )
    .map((client) => {
      const planned = allPosts.filter(
        (post) =>
          post.clientId === client.id &&
          ((post.scheduledFor && weekSet.has(post.scheduledFor)) ||
            (post.publishedAt && weekSet.has(toDateKey(post.publishedAt)))),
      ).length;
      return { client, planned, target: client.cadencePerWeek! };
    })
    .filter((row) => row.planned < row.target);

  // Section 5: recently approved → ready to publish.
  const readyToPublish = allPosts
    .filter((post) => post.status === "approved")
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-8">
      <OnboardingChecklist workspaceId={workspace.id} />

      <h1 className="text-2xl font-semibold">Needs attention</h1>

      <Section
        title="Drafts awaiting my edit"
        empty="No drafts waiting. Generate or write one from a client's pipeline."
        count={draftsAwaitingEdit.length}
      >
        {draftsAwaitingEdit.map((post) => (
          <Link
            key={post.id}
            href={`/app/posts/${post.id}`}
            className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50"
          >
            <span className="truncate">{postTitle(post)}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {nameByClient.get(post.clientId)}
            </span>
          </Link>
        ))}
      </Section>

      <Section
        title="Approvals pending"
        empty="Nothing out for review. Send a draft for approval and track it here."
        count={approvalsPending.length}
      >
        {approvalsPending.map(({ post, hoursWaiting, nudgeCount }) => (
          <Link
            key={post.id}
            href={`/app/posts/${post.id}`}
            className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50"
          >
            <span className="truncate">{postTitle(post)}</span>
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              <span>{nameByClient.get(post.clientId)}</span>
              {hoursWaiting != null && <span>{hoursWaiting}h waiting</span>}
              <Badge variant="secondary">
                {nudgeCount === 0
                  ? "no nudges"
                  : `${nudgeCount} nudge${nudgeCount > 1 ? "s" : ""}`}
              </Badge>
            </span>
          </Link>
        ))}
      </Section>

      <Section
        title="Changes requested"
        empty="No change requests. When a client asks for edits, the post lands here."
        count={changesRequested.length}
      >
        {changesRequested.map((post) => {
          const approval = latestApprovalByPost.get(post.id);
          return (
            <Link
              key={post.id}
              href={`/app/posts/${post.id}`}
              className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50"
            >
              <span className="truncate">
                {postTitle(post)}
                {approval?.comment && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    “
                    {approval.comment.length > 60
                      ? `${approval.comment.slice(0, 60)}…`
                      : approval.comment}
                    ”
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {nameByClient.get(post.clientId)}
              </span>
            </Link>
          );
        })}
      </Section>

      <Section
        title="Due this week vs cadence"
        empty="All clients are on track for their posting cadence this week."
        count={cadenceRows.length}
      >
        {cadenceRows.map(({ client, planned, target }) => (
          <Link
            key={client.id}
            href={`/app/clients/${client.id}`}
            className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50"
          >
            <span>{client.name}</span>
            <span className="text-xs text-muted-foreground">
              {planned} of {target} planned this week
            </span>
          </Link>
        ))}
      </Section>

      <Section
        title="Recently approved — ready to publish"
        empty="Nothing approved yet. Approved posts queue up here for manual publishing."
        count={readyToPublish.length}
      >
        {readyToPublish.map((post) => (
          <Link
            key={post.id}
            href={`/app/posts/${post.id}`}
            className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/50"
          >
            <span className="truncate">{postTitle(post)}</span>
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              <span>{nameByClient.get(post.clientId)}</span>
              {post.scheduledFor && <span>{post.scheduledFor}</span>}
            </span>
          </Link>
        ))}
      </Section>
    </div>
  );
}
