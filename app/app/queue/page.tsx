import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { and, asc, eq, sql } from "drizzle-orm";
import { CopyPostButton } from "@/components/posts/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { clients, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { LINKEDIN_CHAR_LIMIT } from "@/lib/post-text";
import { markPublishedAction } from "../posts/actions";

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ published?: string; error?: string }>;
}) {
  const { published, error } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const rows = await db
    .select({ post: posts, client: clients })
    .from(posts)
    .innerJoin(clients, eq(posts.clientId, clients.id))
    .where(
      and(
        eq(clients.workspaceId, workspace.id),
        eq(posts.status, "approved"),
      ),
    )
    .orderBy(sql`${posts.scheduledFor} asc nulls last`, asc(posts.updatedAt));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Approved queue</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Copy the post, paste it into LinkedIn, hit post, then mark it
          published here. We never touch your LinkedIn account.
        </p>
      </div>

      {published && (
        <p className="text-sm text-emerald-600" role="status">
          Marked as published. 🎉
        </p>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error === "not-approved"
            ? "That post isn't in the approved queue anymore."
            : "Post not found."}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Nothing in the queue</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Approved posts land here, sorted by their scheduled date, ready to
            copy into LinkedIn.
          </p>
          <Button asChild className="mt-4" variant="outline">
            <Link href="/app/clients">Go to a client&apos;s pipeline</Link>
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map(({ post, client }) => {
            const text = post.currentText ?? post.sentText ?? "";
            const overLimit = (post.charCount ?? 0) > LINKEDIN_CHAR_LIMIT;
            const markPublished = markPublishedAction.bind(null, post.id);
            return (
              <li key={post.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium">{client.name}</span>
                    {post.scheduledFor ? (
                      <Badge variant="secondary">{post.scheduledFor}</Badge>
                    ) : (
                      <Badge variant="outline">unscheduled</Badge>
                    )}
                    {overLimit && (
                      <Badge variant="destructive">
                        over {LINKEDIN_CHAR_LIMIT.toLocaleString()} chars
                      </Badge>
                    )}
                  </div>
                  <Link
                    href={`/app/posts/${post.id}`}
                    className="text-xs text-muted-foreground underline"
                  >
                    Open post
                  </Link>
                </div>

                <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">
                  {text}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <CopyPostButton text={text} />
                  <Button asChild variant="outline" size="sm">
                    <a
                      href="https://www.linkedin.com/feed/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="size-3.5" /> Open LinkedIn
                    </a>
                  </Button>
                  <form action={markPublished}>
                    <SubmitButton size="sm" pendingLabel="Publishing…">
                      Mark as published
                    </SubmitButton>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
