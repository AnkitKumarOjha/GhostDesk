/* eslint-disable @next/next/no-img-element */
import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { ApprovalForm } from "@/components/approve/approval-form";
import { ChatWidget } from "@/components/chat/chat-widget";
import {
  PreviousRounds,
  type PreviousRound,
} from "@/components/approve/previous-rounds";
import { LinkedInPreview } from "@/components/posts/linkedin-preview";
import { getDb } from "@/db";
import {
  approvalLinks,
  approvals,
  clients,
  postComments,
  posts,
  workspaces,
} from "@/db/schema";
import { isValidTokenFormat, verifyApprovalToken } from "@/lib/approval-tokens";
import { workspaceBranding } from "@/lib/plan";
import { splitIntoParagraphs } from "@/lib/post-text";
import { rateLimit } from "@/lib/rate-limit";
import { decideAction } from "../actions";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Review this post",
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col gap-5 p-4 pb-28">
      {children}
      {/* Extra bottom padding above keeps the chat FAB clear of the Approve
          / Request-changes buttons. */}
      <ChatWidget variant="public" />
    </main>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Shell>
      <div className="mt-16 text-center">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      </div>
    </Shell>
  );
}

async function loadContext(postId: string) {
  const db = getDb();
  const [row] = await db
    .select({ post: posts, client: clients, workspace: workspaces })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .innerJoin(workspaces, eq(clients.workspaceId, workspaces.id))
    .where(eq(posts.id, postId));
  return row ?? null;
}

/**
 * Earlier review rounds for this post (every link except the current one that
 * carried a snapshot), most recent first, with the decision and any comments.
 */
async function loadPreviousRounds(
  postId: string,
  currentLinkId: string,
): Promise<PreviousRound[]> {
  const db = getDb();
  const priorLinks = await db.query.approvalLinks.findMany({
    where: and(
      eq(approvalLinks.postId, postId),
      ne(approvalLinks.id, currentLinkId),
    ),
    orderBy: [asc(approvalLinks.createdAt)],
  });
  const withText = priorLinks.filter((link) => link.sentText);
  if (withText.length === 0) return [];

  const linkIds = withText.map((link) => link.id);
  const priorApprovals = await db.query.approvals.findMany({
    where: inArray(approvals.approvalLinkId, linkIds),
  });
  const approvalByLink = new Map(
    priorApprovals.map((approval) => [approval.approvalLinkId, approval]),
  );
  const approvalIds = priorApprovals.map((approval) => approval.id);
  const notes =
    approvalIds.length > 0
      ? await db.query.postComments.findMany({
          where: inArray(postComments.approvalId, approvalIds),
        })
      : [];
  const notesByApproval = new Map<string, typeof notes>();
  for (const note of notes) {
    if (!note.approvalId) continue;
    notesByApproval.set(note.approvalId, [
      ...(notesByApproval.get(note.approvalId) ?? []),
      note,
    ]);
  }

  // Build oldest→newest with version labels, then reverse to newest-first.
  const rounds: PreviousRound[] = withText.map((link, index) => {
    const approval = approvalByLink.get(link.id) ?? null;
    const roundNotes = approval
      ? (notesByApproval.get(approval.id) ?? [])
      : [];
    return {
      id: link.id,
      versionLabel: `Version ${index + 1}`,
      decidedAt: approval?.decidedAt ?? null,
      decision: approval?.decision ?? null,
      decidedName: approval?.decidedName ?? null,
      comment: approval?.comment ?? null,
      text: link.sentText ?? "",
      paragraphNotes: roundNotes.map((note) => ({
        paragraphIndex: note.paragraphIndex,
        body: note.body,
      })),
    };
  });
  return rounds.reverse();
}

export default async function ApprovePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const { token } = await params;
  const { e } = await searchParams;

  if (!isValidTokenFormat(token)) notFound();

  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const tokenDigest = createHash("sha256")
    .update(token)
    .digest("hex")
    .slice(0, 16);

  const ipLimit = rateLimit(`approve-get:ip:${ip}`, {
    limit: 60,
    windowMs: 60_000,
  });
  const tokenLimit = rateLimit(`approve-get:token:${tokenDigest}`, {
    limit: 300,
    windowMs: 60 * 60_000,
  });
  if (!ipLimit.allowed || !tokenLimit.allowed) {
    return (
      <Message
        title="Slow down a moment"
        body="Too many requests. Wait a minute and reload the page."
      />
    );
  }

  const verdict = await verifyApprovalToken(token);

  if (!verdict.ok) {
    if (verdict.reason === "not_found") notFound();
    if (verdict.reason === "revoked") {
      return (
        <Message
          title="This link was replaced"
          body="A newer review link exists for this post. Use the most recent one you received, or ask for it to be resent."
        />
      );
    }
    if (verdict.reason === "expired") {
      return (
        <Message
          title="This link has expired"
          body="Review links expire after a while for safety. Ask for a fresh one."
        />
      );
    }
    // decided → thank-you / read-only state
    const db = getDb();
    const link = await db.query.approvalLinks.findFirst({
      where: eq(approvalLinks.token, token),
    });
    const approval = link
      ? await db.query.approvals.findFirst({
          where: eq(approvals.approvalLinkId, link.id),
        })
      : null;
    const approved = approval?.decision === "approved";
    return (
      <Message
        title={approved ? "Post approved — thank you!" : "Thanks, feedback sent"}
        body={
          approved
            ? `You approved this post${approval?.decidedName ? ` as ${approval.decidedName}` : ""}. Nothing else to do.`
            : "Your change request was passed along. You'll get a fresh link when the new version is ready."
        }
      />
    );
  }

  const context = await loadContext(verdict.link.postId);
  if (!context) notFound();
  const { post, client, workspace } = context;

  const text = verdict.link.sentText ?? post.sentText ?? post.currentText ?? "";
  const branding = workspaceBranding(workspace);
  const accentColor = branding?.accentColor ?? null;
  const boundAction = decideAction.bind(null, token);
  const previousRounds = await loadPreviousRounds(post.id, verdict.link.id);

  return (
    <Shell>
      <header className="flex items-center gap-3 border-b pb-4">
        {branding?.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={`${workspace.name} logo`}
            className="h-8 w-auto"
          />
        ) : null}
        <div>
          <p className="text-sm font-semibold">{workspace.name}</p>
          <p className="text-xs text-muted-foreground">
            sent you a post to review
          </p>
        </div>
      </header>

      <h1 className="text-lg font-semibold">
        Hi {client.name.split(" ")[0]} 👋
      </h1>
      <p className="-mt-3 text-sm text-muted-foreground">
        Here&apos;s your next LinkedIn post. Approve it, or tell us what to
        change — no login needed.
      </p>

      {e === "slow" && (
        <p className="text-sm text-destructive" role="alert">
          Too many attempts — wait a minute and try again.
        </p>
      )}
      {e === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Something was off with the form. Please try again.
        </p>
      )}

      <LinkedInPreview
        name={client.name}
        headline={client.roleHeadline}
        text={text}
      />

      <PreviousRounds rounds={previousRounds} currentText={text} />

      <ApprovalForm
        action={boundAction}
        clientName={client.name}
        paragraphs={splitIntoParagraphs(text)}
        accentColor={accentColor}
      />

      <footer className="mt-auto pt-6 text-center text-xs text-muted-foreground">
        {branding ? workspace.name : "Sent via GhostDesk"}
      </footer>
    </Shell>
  );
}
