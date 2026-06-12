import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { CopyTextButton } from "@/components/copy-text-button";
import { PostEditor } from "@/components/posts/post-editor";
import { Badge } from "@/components/ui/badge";
import { StagedSubmitButton } from "@/components/staged-submit-button";
import { SubmitButton } from "@/components/submit-button";
import { getDb } from "@/db";
import { approvalLinks, approvals, nudges, postComments } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { POST_STATUS_LABELS } from "@/lib/post-status";
import { getPostForWorkspace } from "@/lib/posts";
import { desc as descVersions } from "drizzle-orm";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { voiceSpecs } from "@/db/schema";
import { VoiceCheckPanel } from "@/components/posts/voice-check-panel";
import { metrics } from "@/db/schema";
import {
  chooseVariantAction,
  generateDraftAction,
  rewriteSelectionAction,
  saveMetricsAction,
  sendForApprovalAction,
  toggleLinkNudgesAction,
  updatePostContentAction,
  voiceCheckAction,
} from "../actions";

const METRIC_INPUTS = [
  { name: "impressions", label: "Impressions" },
  { name: "reactions", label: "Reactions" },
  { name: "comments", label: "Comments" },
  { name: "reposts", label: "Reposts" },
  { name: "dms", label: "DMs received" },
  { name: "leads", label: "Leads / conversations" },
  { name: "meetings", label: "Meetings booked" },
] as const;

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    saved?: string;
    error?: string;
    sent?: string;
    generated?: string;
    chosen?: string;
    checked?: string;
    metrics?: string;
  }>;
}) {
  const { id } = await params;
  const {
    saved,
    error,
    sent,
    generated,
    chosen,
    checked,
    metrics: metricsSaved,
  } = await searchParams;
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(id, workspace.id);
  if (!row) notFound();
  const { post, client } = row;

  const db = getDb();
  const activeLink = await db.query.approvalLinks.findFirst({
    where: and(
      eq(approvalLinks.postId, post.id),
      eq(approvalLinks.status, "active"),
    ),
  });
  const approvalUrl = activeLink
    ? `${process.env.APP_URL ?? "http://localhost:3000"}/approve/${activeLink.token}`
    : null;

  // Permanent audit trail: every decision ever made on this post.
  const decisions = await db.query.approvals.findMany({
    where: eq(approvals.postId, post.id),
    orderBy: [desc(approvals.decidedAt)],
  });
  const paragraphNotes = await db.query.postComments.findMany({
    where: eq(postComments.postId, post.id),
  });
  const notesByApproval = new Map<string, typeof paragraphNotes>();
  for (const note of paragraphNotes) {
    if (!note.approvalId) continue;
    notesByApproval.set(note.approvalId, [
      ...(notesByApproval.get(note.approvalId) ?? []),
      note,
    ]);
  }

  const formatDecidedAt = (date: Date) =>
    date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });

  const linkNudges = activeLink
    ? await db.query.nudges.findMany({
        where: eq(nudges.approvalLinkId, activeLink.id),
      })
    : [];

  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [descVersions(voiceSpecs.version)],
    columns: { version: true },
  });

  const metricsRow =
    post.status === "published"
      ? await db.query.metrics.findFirst({ where: eq(metrics.postId, post.id) })
      : undefined;
  const metricsAction = saveMetricsAction.bind(null, post.id);

  const saveAction = updatePostContentAction.bind(null, post.id);
  const sendAction = sendForApprovalAction.bind(null, post.id);
  const generateAction = generateDraftAction.bind(null, post.id);
  const checkAction = voiceCheckAction.bind(null, post.id);
  const rewriteSelection = rewriteSelectionAction.bind(null, post.id);
  const toggleNudgesAction = activeLink
    ? toggleLinkNudgesAction.bind(null, post.id, activeLink.id)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Post</h1>
        <Badge variant="outline">{POST_STATUS_LABELS[post.status]}</Badge>
        <span className="text-sm text-muted-foreground">
          for{" "}
          <Link href={`/app/clients/${client.id}`} className="underline">
            {client.name}
          </Link>
        </span>
      </div>

      {saved && (
        <p className="text-sm text-emerald-600" role="status">
          Saved.
        </p>
      )}
      {sent === "emailed" && (
        <p className="text-sm text-emerald-600" role="status">
          Approval link emailed to {client.email}. You can also copy it below.
        </p>
      )}
      {sent === "link-only" && (
        <p className="text-sm text-amber-600" role="status">
          Approval link created. Email wasn&apos;t sent
          {client.email ? "" : " (no client email on file)"} — copy the link
          below and share it yourself.
        </p>
      )}
      {error === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Couldn&apos;t save — please check the fields and try again.
        </p>
      )}
      {error === "no-text" && (
        <p className="text-sm text-destructive" role="alert">
          Write the post text before sending it for approval.
        </p>
      )}
      {error === "no-brief" && (
        <p className="text-sm text-destructive" role="alert">
          This post needs a brief before generating a draft.
        </p>
      )}
      {error === "no-spec" && (
        <p className="text-sm text-destructive" role="alert">
          No voice spec for {client.name} yet — extract one from their past
          posts first (Client → Voice training).
        </p>
      )}
      {error === "generate-failed" && (
        <p className="text-sm text-destructive" role="alert">
          Generation failed — check your AI provider key and try again.
        </p>
      )}
      {error === "variant-gone" && (
        <p className="text-sm text-destructive" role="alert">
          That variant is no longer available — generate again.
        </p>
      )}
      {(generated || chosen) && (
        <p className="text-sm text-emerald-600" role="status">
          {generated === "3"
            ? "Three variants generated — pick one below."
            : "Draft generated in this client's voice — review it below."}
        </p>
      )}
      {checked && (
        <p className="text-sm text-emerald-600" role="status">
          Voice check complete — results below.
        </p>
      )}
      {metricsSaved && (
        <p className="text-sm text-emerald-600" role="status">
          Metrics saved.
        </p>
      )}
      {error === "invalid-metrics" && (
        <p className="text-sm text-destructive" role="alert">
          Metrics must be whole numbers (or left blank).
        </p>
      )}
      {error === "not-published" && (
        <p className="text-sm text-destructive" role="alert">
          Metrics can only be entered on published posts.
        </p>
      )}

      {post.status === "published" && (
        <section className="flex flex-col gap-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Performance metrics</h2>
            {metricsRow && (
              <span className="text-xs text-muted-foreground">
                Last entered{" "}
                {metricsRow.enteredAt.toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
            )}
          </div>
          <form
            action={metricsAction}
            className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7"
          >
            {METRIC_INPUTS.map((metric) => (
              <div key={metric.name} className="flex flex-col gap-1">
                <Label htmlFor={`metric-${metric.name}`} className="text-xs">
                  {metric.label}
                </Label>
                <Input
                  id={`metric-${metric.name}`}
                  name={metric.name}
                  type="number"
                  min={0}
                  defaultValue={metricsRow?.[metric.name] ?? ""}
                />
              </div>
            ))}
            <div className="col-span-2 flex items-end sm:col-span-4 lg:col-span-7">
              <SubmitButton size="sm" pendingLabel="Saving…">
                Save metrics
              </SubmitButton>
            </div>
          </form>
          <p className="text-xs text-muted-foreground">
            All optional — fill in what you have from LinkedIn analytics. The
            monthly report uses these numbers.
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">Approval</h2>

        {decisions.length > 0 && (
          <ul className="flex flex-col gap-2">
            {decisions.map((decision) => (
              <li key={decision.id} className="text-sm">
                <p>
                  {decision.decision === "approved" ? (
                    <span className="font-medium text-emerald-600">
                      Approved
                    </span>
                  ) : (
                    <span className="font-medium text-amber-600">
                      Changes requested
                    </span>
                  )}{" "}
                  by {decision.decidedName ?? client.name} ·{" "}
                  {formatDecidedAt(decision.decidedAt)}
                </p>
                {decision.comment && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    “{decision.comment}”
                  </p>
                )}
                {(notesByApproval.get(decision.id) ?? []).map((note) => (
                  <p
                    key={note.id}
                    className="mt-1 border-l-2 pl-2 text-xs text-muted-foreground"
                  >
                    {note.paragraphIndex != null &&
                      `Part ${note.paragraphIndex + 1}: `}
                    {note.body}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
        {activeLink && approvalUrl ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full truncate rounded bg-muted px-2 py-1 text-xs">
                {approvalUrl}
              </code>
              <CopyTextButton text={approvalUrl} />
            </div>
            <p className="text-xs text-muted-foreground">
              {activeLink.expiresAt
                ? `Expires ${activeLink.expiresAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`
                : ""}{" "}
              Waiting for {client.name} to decide.
            </p>
            {linkNudges.length > 0 && (
              <ul className="text-xs text-muted-foreground">
                {linkNudges.map((nudge) => (
                  <li key={nudge.id}>
                    Reminder {nudge.n} sent{" "}
                    {nudge.sentAt.toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <form action={sendAction}>
                <SubmitButton
                  variant="outline"
                  size="sm"
                  pendingLabel="Resending…"
                >
                  Resend (revokes this link)
                </SubmitButton>
              </form>
              {toggleNudgesAction && (
                <form action={toggleNudgesAction}>
                  <SubmitButton variant="ghost" size="sm">
                    {activeLink.nudgesEnabled
                      ? "Pause reminders"
                      : "Resume reminders"}
                  </SubmitButton>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              {client.email
                ? `Sends an email to ${client.email} with a no-login review link.`
                : "No client email on file — you'll get a link to copy and share yourself."}
            </p>
            <form action={sendAction}>
              <SubmitButton
                size="sm"
                disabled={!post.currentText}
                pendingLabel="Sending…"
              >
                Send for approval
              </SubmitButton>
            </form>
          </div>
        )}
      </section>

      {post.brief && (
        <div className="rounded-lg border bg-muted/30 p-3">
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Brief
          </h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{post.brief}</p>
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">Generate in voice</h2>
        {latestSpec ? (
          <form
            action={generateAction}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor="gen-variants" className="text-xs">
                Variants
              </Label>
              <select
                id="gen-variants"
                name="variants"
                defaultValue="1"
                className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
              >
                <option value="1">1 (default)</option>
                <option value="3">3</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="gen-angle" className="text-xs">
                Angle (optional)
              </Label>
              <Input
                id="gen-angle"
                name="angle"
                maxLength={300}
                placeholder="e.g. contrarian, personal story"
                className="w-56"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="gen-length" className="text-xs">
                Length target, chars (optional)
              </Label>
              <Input
                id="gen-length"
                name="lengthTarget"
                type="number"
                min={100}
                max={3000}
                className="w-44"
              />
            </div>
            <StagedSubmitButton
              size="sm"
              stages={[
                "Retrieving similar posts…",
                "Drafting in their voice…",
                "Running the voice check…",
                "Polishing…",
              ]}
            >
              {post.aiDraftText ? "Regenerate draft" : "Generate draft"}
            </StagedSubmitButton>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Extract a voice spec for {client.name} first —{" "}
            <Link href={`/app/clients/${client.id}/voice`} className="underline">
              voice training
            </Link>
            .
          </p>
        )}
        {post.currentText && latestSpec && (
          <div className="flex flex-wrap items-center gap-3">
            <form action={checkAction}>
              <SubmitButton
                variant="outline"
                size="sm"
                pendingLabel="Checking…"
              >
                Voice check current text
              </SubmitButton>
            </form>
            <p className="text-xs text-muted-foreground">
              Generating replaces the editor text below; voice check only
              flags, it never edits.
            </p>
          </div>
        )}
      </section>

      {post.aiCritique && (
        <VoiceCheckPanel
          title={
            post.aiDraftText && post.currentText !== post.aiDraftText
              ? "What the voice check fixed"
              : "Voice check"
          }
          critique={post.aiCritique}
          currentText={post.currentText}
        />
      )}

      {post.aiVariants && post.aiVariants.length > 0 && (
        <section className="flex flex-col gap-3 rounded-lg border p-4">
          <h2 className="text-sm font-semibold">
            Pick a variant ({post.aiVariants.length})
          </h2>
          <div className="grid gap-3 lg:grid-cols-3">
            {post.aiVariants.map((variant, index) => {
              const chooseWithIndex = chooseVariantAction.bind(
                null,
                post.id,
                index,
              );
              return (
                <div
                  key={index}
                  className="flex flex-col gap-2 rounded-md border p-3"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Variant {index + 1}</span>
                    <span>
                      {variant.charCount.toLocaleString()} chars · voice{" "}
                      {variant.critique.voice_match_score}/100
                    </span>
                  </div>
                  <p className="max-h-64 overflow-y-auto whitespace-pre-wrap text-sm">
                    {variant.text}
                  </p>
                  <form action={chooseWithIndex}>
                    <SubmitButton size="sm" pendingLabel="Applying…">
                      Use this one
                    </SubmitButton>
                  </form>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <PostEditor
        action={saveAction}
        rewriteSelectionAction={latestSpec ? rewriteSelection : undefined}
        initialText={post.currentText ?? ""}
        initialScheduledFor={post.scheduledFor ?? ""}
        clientName={client.name}
        clientHeadline={client.roleHeadline}
      />
    </div>
  );
}
