import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getDb } from "@/db";
import { clientPosts, clients, voiceSpecs } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { voiceSpecSummary } from "@/lib/voice-spec";
import { MAX_HOOK_SLOTS } from "@/lib/voice-spec-form";
import { saveVoiceSpecAction } from "../actions";

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export default async function VoiceSpecPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string; version?: string }>;
}) {
  const { id } = await params;
  const { error, saved, version } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const versions = await db.query.voiceSpecs.findMany({
    where: eq(voiceSpecs.clientId, client.id),
    orderBy: [desc(voiceSpecs.version)],
  });
  const postCount = await db.$count(
    clientPosts,
    eq(clientPosts.clientId, client.id),
  );

  const requested = version
    ? versions.find((row) => String(row.version) === version)
    : undefined;
  const shown = requested ?? versions[0];

  if (!shown) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Voice spec</h1>
        <p className="text-sm text-muted-foreground">
          No voice spec yet for{" "}
          <Link href={`/app/clients/${client.id}`} className="underline">
            {client.name}
          </Link>
          . Extract one from their past posts first.
        </p>
        <div>
          <Button asChild variant="outline">
            <Link href={`/app/clients/${client.id}/voice`}>
              Go to voice training
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const spec = shown.spec;
  const saveAction = saveVoiceSpecAction.bind(null, client.id);
  const isOldVersion = shown.version !== versions[0].version;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Voice spec</h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/app/clients/${client.id}`} className="underline">
              {client.name}
            </Link>{" "}
            · v{shown.version} ({shown.source}) ·{" "}
            {shown.createdAt.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {postCount < 5 && (
            <Badge variant="outline">
              Low data — built from {postCount}{" "}
              {postCount === 1 ? "post" : "posts"}; add more to improve voice
            </Badge>
          )}
          <Button asChild variant="outline">
            <Link href={`/app/clients/${client.id}/voice`}>Voice training</Link>
          </Button>
        </div>
      </div>

      {error === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Couldn&apos;t save — check that percentages are 0–100 and no required
          field is empty.
        </p>
      )}
      {saved && (
        <p className="text-sm text-emerald-700" role="status">
          {saved === "flywheel"
            ? "Tune-up applied — new flywheel version is now live."
            : `Saved as v${saved} (human).`}
        </p>
      )}
      {isOldVersion && (
        <p className="text-sm text-amber-700" role="status">
          Viewing v{shown.version} — saving below will create a new latest
          version from this content.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>In one line</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {voiceSpecSummary(spec).map((trait) => (
            <Badge key={trait} variant="secondary">
              {trait}
            </Badge>
          ))}
        </CardContent>
      </Card>

      <form action={saveAction} className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Sentence stats</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="avgSentenceLength">Avg words/sentence</Label>
              <Input
                id="avgSentenceLength"
                name="avgSentenceLength"
                type="number"
                min={1}
                step="0.1"
                required
                defaultValue={spec.sentence_stats.avg_sentence_length_words}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="shortPct">Short %</Label>
              <Input
                id="shortPct"
                name="shortPct"
                type="number"
                min={0}
                max={100}
                required
                defaultValue={spec.sentence_stats.length_distribution.short_pct}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="mediumPct">Medium %</Label>
              <Input
                id="mediumPct"
                name="mediumPct"
                type="number"
                min={0}
                max={100}
                required
                defaultValue={spec.sentence_stats.length_distribution.medium_pct}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="longPct">Long %</Label>
              <Input
                id="longPct"
                name="longPct"
                type="number"
                min={0}
                max={100}
                required
                defaultValue={spec.sentence_stats.length_distribution.long_pct}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="paragraphStyle">Paragraph style</Label>
              <select
                id="paragraphStyle"
                name="paragraphStyle"
                defaultValue={spec.sentence_stats.paragraph_style}
                className="border-input h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs"
              >
                <option value="one_line">One-line</option>
                <option value="blocks">Blocks</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hooks</CardTitle>
            <CardDescription>
              Recurring opening patterns with verbatim examples (one per line,
              up to 3). Empty slots are ignored.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: MAX_HOOK_SLOTS }).map((_, slot) => {
              const hook = spec.hooks[slot];
              return (
                <div key={slot} className="flex flex-col gap-2 rounded-md border p-3">
                  <Label htmlFor={`hookPattern${slot}`}>
                    Pattern {slot + 1}
                  </Label>
                  <Input
                    id={`hookPattern${slot}`}
                    name={`hookPattern${slot}`}
                    defaultValue={hook?.pattern ?? ""}
                    placeholder="e.g. contrarian one-liner"
                  />
                  <Label htmlFor={`hookExamples${slot}`}>
                    Verbatim examples
                  </Label>
                  <Textarea
                    id={`hookExamples${slot}`}
                    name={`hookExamples${slot}`}
                    rows={3}
                    defaultValue={hook?.examples.join("\n") ?? ""}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Formatting</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="lineBreakHabits">Line-break habits</Label>
              <Input
                id="lineBreakHabits"
                name="lineBreakHabits"
                required
                defaultValue={spec.formatting.line_break_habits}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="listUsage">List usage</Label>
              <Input
                id="listUsage"
                name="listUsage"
                required
                defaultValue={spec.formatting.list_usage}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="emojiPolicy">Emoji policy</Label>
              <Input
                id="emojiPolicy"
                name="emojiPolicy"
                required
                defaultValue={spec.formatting.emoji_policy}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="observedEmojis">
                Observed emojis (one per line)
              </Label>
              <Textarea
                id="observedEmojis"
                name="observedEmojis"
                rows={2}
                defaultValue={spec.formatting.observed_emojis.join("\n")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="capitalizationQuirks">
                Capitalization quirks
              </Label>
              <Input
                id="capitalizationQuirks"
                name="capitalizationQuirks"
                required
                defaultValue={spec.formatting.capitalization_quirks}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="punctuationQuirks">Punctuation quirks</Label>
              <Input
                id="punctuationQuirks"
                name="punctuationQuirks"
                required
                defaultValue={spec.formatting.punctuation_quirks}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vocabulary, opinions, stories</CardTitle>
            <CardDescription>One entry per line.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="signaturePhrases">
                Signature words & phrases (use)
              </Label>
              <Textarea
                id="signaturePhrases"
                name="signaturePhrases"
                rows={4}
                defaultValue={spec.vocabulary.signature_phrases.join("\n")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="bannedWords">Banned words (never use)</Label>
              <Textarea
                id="bannedWords"
                name="bannedWords"
                rows={4}
                defaultValue={spec.vocabulary.banned_words.join("\n")}
              />
              <FieldHint>
                The global AI-tell blacklist applies on top of this list.
              </FieldHint>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="opinions">Opinions & stances</Label>
              <Textarea
                id="opinions"
                name="opinions"
                rows={4}
                defaultValue={spec.opinions_and_stances.join("\n")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="storyPatterns">Story patterns</Label>
              <Textarea
                id="storyPatterns"
                name="storyPatterns"
                rows={4}
                defaultValue={spec.story_patterns.join("\n")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="ctaStyle">CTA style (how posts end)</Label>
              <Input
                id="ctaStyle"
                name="ctaStyle"
                required
                defaultValue={spec.cta_style}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="topics">Topics</Label>
              <Textarea
                id="topics"
                name="topics"
                rows={3}
                defaultValue={spec.topics.join("\n")}
              />
            </div>
          </CardContent>
        </Card>

        <div>
          <SubmitButton pendingLabel="Saving…">
            Save as new version
          </SubmitButton>
        </div>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Version history</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-1 text-sm">
            {versions.map((row) => (
              <li key={row.id} className="flex items-center gap-2">
                <Link
                  href={`/app/clients/${client.id}/voice/spec?version=${row.version}`}
                  className={
                    row.version === shown.version ? "font-semibold" : "underline"
                  }
                >
                  v{row.version}
                </Link>
                <Badge variant="outline">{row.source}</Badge>
                <span className="text-muted-foreground">
                  {row.createdAt.toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
