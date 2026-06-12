import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StagedSubmitButton } from "@/components/staged-submit-button";
import { SubmitButton } from "@/components/submit-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getDb } from "@/db";
import { clientPosts, clients, voiceSpecs } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import {
  addVoicePostAction,
  addVoicePostsBulkAction,
  deleteVoicePostAction,
  generateVoiceSpecAction,
  updateVoicePostAction,
} from "./actions";

const ERROR_MESSAGES: Record<string, string> = {
  empty: "Nothing to add — the paste box was empty.",
  "too-large":
    "That paste has too many posts (max 50) or a post over 6,000 characters.",
  invalid: "The post text can't be empty or longer than 6,000 characters.",
  "no-posts": "Add at least one past post before extracting a voice spec.",
  "extract-failed":
    "Voice spec extraction failed — check your AI provider key and try again.",
};

export default async function VoiceTrainingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; added?: string; spec?: string }>;
}) {
  const { id } = await params;
  const { error, added, spec } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const voicePosts = await db.query.clientPosts.findMany({
    where: eq(clientPosts.clientId, client.id),
    orderBy: [desc(clientPosts.createdAt)],
  });
  const latestSpec = await db.query.voiceSpecs.findFirst({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [desc(voiceSpecs.version)],
  });

  const bulkAction = addVoicePostsBulkAction.bind(null, client.id);
  const singleAction = addVoicePostAction.bind(null, client.id);
  const extractAction = generateVoiceSpecAction.bind(null, client.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Voice training</h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/app/clients/${client.id}`} className="underline">
              {client.name}
            </Link>{" "}
            · {voicePosts.length} past{" "}
            {voicePosts.length === 1 ? "post" : "posts"} — paste 10–30 of their
            real LinkedIn posts for the best voice match.
          </p>
        </div>
        {voicePosts.length > 0 && voicePosts.length < 5 && (
          <Badge variant="outline">
            Low data — add more posts to improve voice
          </Badge>
        )}
      </div>

      {error && ERROR_MESSAGES[error] && (
        <p className="text-sm text-destructive" role="alert">
          {ERROR_MESSAGES[error]}
        </p>
      )}
      {added && (
        <p className="text-sm text-emerald-700" role="status">
          Added {added} {added === "1" ? "post" : "posts"}.
        </p>
      )}
      {spec && (
        <p className="text-sm text-emerald-700" role="status">
          Voice spec v{spec} extracted.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Voice spec</CardTitle>
          <CardDescription>
            {latestSpec
              ? `Latest: v${latestSpec.version} (${latestSpec.source}) · re-running creates a new version.`
              : "Run the extractor over the saved posts + tone quiz to build this client's voice spec."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <form action={extractAction}>
            <StagedSubmitButton
              stages={[
                "Reading the posts…",
                "Finding hooks & rhythm…",
                "Building the voice spec…",
              ]}
              disabled={voicePosts.length === 0}
            >
              {latestSpec ? "Re-extract voice spec" : "Extract voice spec"}
            </StagedSubmitButton>
          </form>
          {latestSpec && (
            <>
              <Button asChild variant="outline">
                <Link href={`/app/clients/${client.id}/voice/spec`}>
                  View / edit spec
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={`/app/clients/${client.id}/voice/tune-up`}>
                  Voice tune-up
                </Link>
              </Button>
            </>
          )}
          {voicePosts.length > 0 && voicePosts.length < 5 && (
            <p className="text-sm text-muted-foreground">
              Works best with 10+ posts — extraction will run but flag low data.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Bulk paste</CardTitle>
            <CardDescription>
              Paste several posts at once, separated by a line containing only
              three dashes (---). Line breaks inside each post are kept.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={bulkAction} className="flex flex-col gap-3">
              <Textarea
                name="bulk"
                required
                rows={10}
                placeholder={"First post text…\n---\nSecond post text…"}
              />
              <SubmitButton pendingLabel="Adding…">Add posts</SubmitButton>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add one post</CardTitle>
            <CardDescription>
              With an optional URL and performance note.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={singleAction} className="flex flex-col gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="voice-text">Post text</Label>
                <Textarea id="voice-text" name="text" required rows={6} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="voice-url">LinkedIn URL (optional)</Label>
                <Input id="voice-url" name="url" type="url" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="voice-perf">
                  Performance note (optional, e.g. “did well”)
                </Label>
                <Input id="voice-perf" name="perfNote" />
              </div>
              <SubmitButton pendingLabel="Adding…">Add post</SubmitButton>
            </form>
          </CardContent>
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Saved posts</h2>
        {voicePosts.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No past posts yet. Paste some above — the voice spec is only as
            good as the examples it learns from.
          </p>
        )}
        {voicePosts.map((voicePost) => {
          const updateWithIds = updateVoicePostAction.bind(
            null,
            client.id,
            voicePost.id,
          );
          const deleteWithIds = deleteVoicePostAction.bind(
            null,
            client.id,
            voicePost.id,
          );
          const preview = voicePost.text.split("\n")[0].slice(0, 120);
          return (
            <details
              key={voicePost.id}
              className="rounded-lg border bg-card text-card-foreground"
            >
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">
                  {preview}
                </span>
                {voicePost.perfNote && (
                  <Badge variant="secondary">{voicePost.perfNote}</Badge>
                )}
                <Badge variant="outline">
                  {voicePost.embedding ? "embedded" : "no embedding"}
                </Badge>
                <span className="text-muted-foreground">
                  {voicePost.text.length.toLocaleString()} chars
                </span>
              </summary>
              <div className="border-t px-4 py-3">
                <form action={updateWithIds} className="flex flex-col gap-3">
                  <Textarea
                    name="text"
                    required
                    rows={8}
                    defaultValue={voicePost.text}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      name="url"
                      type="url"
                      placeholder="LinkedIn URL (optional)"
                      defaultValue={voicePost.url ?? ""}
                    />
                    <Input
                      name="perfNote"
                      placeholder="Performance note (optional)"
                      defaultValue={voicePost.perfNote ?? ""}
                    />
                  </div>
                  <div className="flex gap-2">
                    <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
                    <SubmitButton
                      variant="destructive"
                      formAction={deleteWithIds}
                      pendingLabel="Deleting…"
                    >
                      Delete
                    </SubmitButton>
                  </div>
                </form>
              </div>
            </details>
          );
        })}
      </section>
    </div>
  );
}
