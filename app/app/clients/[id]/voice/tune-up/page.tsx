import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getDb } from "@/db";
import { clients, editDiffs, postComments, posts, voiceSpecs } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { applyTuneUpAction, proposeTuneUpAction } from "../actions";

const ERROR_MESSAGES: Record<string, string> = {
  "no-spec": "Extract a voice spec first — the tune-up adjusts an existing spec.",
  "no-evidence":
    "Nothing to learn from yet — send some AI drafts (edits are captured automatically) or collect client comments first.",
  "propose-failed":
    "Proposal generation failed — check your AI provider key and try again.",
};

export default async function TuneUpPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; dismissed?: string }>;
}) {
  const { id } = await params;
  const { error, dismissed } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [desc(voiceSpecs.version)],
    columns: { version: true, source: true },
  });
  const diffs = await db.query.editDiffs.findMany({
    where: eq(editDiffs.clientId, client.id),
    orderBy: [desc(editDiffs.createdAt)],
    limit: 20,
  });
  const clientPostIds = (
    await db.query.posts.findMany({
      where: eq(posts.clientId, client.id),
      columns: { id: true },
    })
  ).map((post) => post.id);
  const comments =
    clientPostIds.length > 0
      ? await db.query.postComments.findMany({
          where: inArray(postComments.postId, clientPostIds),
          orderBy: [desc(postComments.createdAt)],
          limit: 30,
        })
      : [];

  const proposals = client.tuneUpProposals ?? [];
  const proposeAction = proposeTuneUpAction.bind(null, client.id);
  const applyAction = applyTuneUpAction.bind(null, client.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Voice tune-up</h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/app/clients/${client.id}`} className="underline">
              {client.name}
            </Link>{" "}
            ·{" "}
            {latestSpec
              ? `spec v${latestSpec.version} (${latestSpec.source})`
              : "no voice spec yet"}{" "}
            · learns from your edits and client comments.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/app/clients/${client.id}/voice/spec`}>
            View voice spec
          </Link>
        </Button>
      </div>

      {error && ERROR_MESSAGES[error] && (
        <p className="text-sm text-destructive" role="alert">
          {ERROR_MESSAGES[error]}
        </p>
      )}
      {dismissed && (
        <p className="text-sm text-muted-foreground" role="status">
          Proposals dismissed — nothing was changed.
        </p>
      )}

      {proposals.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Proposed spec changes</CardTitle>
            <CardDescription>
              Tick the ones that match your judgment. Applying creates a new
              spec version (source: flywheel); the rest are discarded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={applyAction} className="flex flex-col gap-4">
              {proposals.map((proposal, index) => (
                <label
                  key={index}
                  className="flex cursor-pointer items-start gap-3 rounded-md border p-3"
                >
                  <input
                    type="checkbox"
                    name={`accept${index}`}
                    className="mt-1 size-4"
                  />
                  <div className="flex min-w-0 flex-col gap-1 text-sm">
                    <span className="font-medium">{proposal.field}</span>
                    <p className="text-xs text-muted-foreground">
                      {proposal.reason}
                    </p>
                    <p className="whitespace-pre-wrap text-xs">
                      <span className="text-destructive line-through">
                        {proposal.current_value}
                      </span>
                      {"\n"}
                      <span className="text-emerald-700">
                        {proposal.proposed_value}
                      </span>
                    </p>
                  </div>
                </label>
              ))}
              <div className="flex gap-2">
                <SubmitButton pendingLabel="Applying…">
                  Apply selected
                </SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Run a tune-up</CardTitle>
            <CardDescription>
              Looks at {diffs.length} captured{" "}
              {diffs.length === 1 ? "edit" : "edits"} and {comments.length}{" "}
              client {comments.length === 1 ? "comment" : "comments"}, then
              proposes specific spec changes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={proposeAction}>
              <SubmitButton
                pendingLabel="Analyzing… (~30s)"
                disabled={
                  !latestSpec || (diffs.length === 0 && comments.length === 0)
                }
              >
                Propose changes
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Accumulated evidence</h2>
        {diffs.length === 0 && comments.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nothing captured yet. Every time you edit an AI draft and send it
            for approval, the edit pattern lands here automatically.
          </p>
        )}
        {diffs.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Your edit patterns</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {diffs.map((diff) => (
                <li key={diff.id} className="flex items-center gap-2">
                  <Badge variant="outline">
                    {diff.createdAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </Badge>
                  <span>
                    {diff.patternSummary ?? "(no summary — diff stored)"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {comments.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Client comments</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {comments.map((comment) => (
                <li key={comment.id} className="text-muted-foreground">
                  “{comment.body}”
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
