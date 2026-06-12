import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { KanbanBoard } from "@/components/posts/kanban-board";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getDb } from "@/db";
import { clients, posts } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { createPostAction } from "@/app/app/posts/actions";
import { deleteClientAction } from "../actions";

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const { workspace } = await requireWorkspace();
  const db = getDb();

  const client = await db.query.clients.findFirst({
    where: and(eq(clients.id, id), eq(clients.workspaceId, workspace.id)),
  });
  if (!client) notFound();

  const clientPostRows = await db.query.posts.findMany({
    where: eq(posts.clientId, client.id),
    orderBy: [desc(posts.updatedAt)],
  });

  const deleteWithId = deleteClientAction.bind(null, client.id);
  const createPostWithClient = createPostAction.bind(null, client.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">{client.name}</h1>
          <Badge variant="outline">{client.status}</Badge>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href={`/app/clients/${client.id}/voice`}>Voice training</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/app/clients/${client.id}/reports`}>Reports</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/app/clients/${client.id}/edit`}>Edit</Link>
          </Button>
          <form action={deleteWithId}>
            <SubmitButton variant="destructive" pendingLabel="Deleting…">
              Delete
            </SubmitButton>
          </form>
        </div>
      </div>

      {error === "has-data" && (
        <p className="text-sm text-destructive" role="alert">
          This client has posts or other data and can&apos;t be deleted. Set
          their status to archived instead.
        </p>
      )}
      {error === "invalid-brief" && (
        <p className="text-sm text-destructive" role="alert">
          The post idea can&apos;t be empty.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Pipeline</h2>
          <form action={createPostWithClient} className="flex gap-2">
            <Input
              name="brief"
              required
              maxLength={2000}
              placeholder="New post idea or brief…"
              className="w-64"
            />
            <SubmitButton variant="outline" pendingLabel="Adding…">
              Add idea
            </SubmitButton>
          </form>
        </div>
        <KanbanBoard
          posts={clientPostRows.map((post) => ({
            id: post.id,
            status: post.status,
            brief: post.brief,
            currentText: post.currentText,
            scheduledFor: post.scheduledFor,
            charCount: post.charCount,
          }))}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Headline / role</dt>
              <dd>{client.roleHeadline ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Company</dt>
              <dd>{client.company ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Contact email</dt>
              <dd>{client.email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">LinkedIn</dt>
              <dd>
                {client.linkedinUrl ? (
                  <a
                    href={client.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {client.linkedinUrl}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Timezone</dt>
              <dd>{client.timezone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Posting cadence target</dt>
              <dd>
                {client.cadencePerWeek != null
                  ? `${client.cadencePerWeek} posts/week`
                  : "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Notes</dt>
              <dd className="whitespace-pre-wrap">{client.notes ?? "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}
