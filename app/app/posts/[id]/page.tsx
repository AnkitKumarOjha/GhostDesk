import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { CopyTextButton } from "@/components/copy-text-button";
import { PostEditor } from "@/components/posts/post-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { approvalLinks } from "@/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { POST_STATUS_LABELS } from "@/lib/post-status";
import { getPostForWorkspace } from "@/lib/posts";
import { sendForApprovalAction, updatePostContentAction } from "../actions";

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string; sent?: string }>;
}) {
  const { id } = await params;
  const { saved, error, sent } = await searchParams;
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

  const saveAction = updatePostContentAction.bind(null, post.id);
  const sendAction = sendForApprovalAction.bind(null, post.id);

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

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">Approval</h2>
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
            <form action={sendAction}>
              <Button type="submit" variant="outline" size="sm">
                Resend (revokes this link)
              </Button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              {client.email
                ? `Sends an email to ${client.email} with a no-login review link.`
                : "No client email on file — you'll get a link to copy and share yourself."}
            </p>
            <form action={sendAction}>
              <Button type="submit" size="sm" disabled={!post.currentText}>
                Send for approval
              </Button>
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

      <PostEditor
        action={saveAction}
        initialText={post.currentText ?? ""}
        initialScheduledFor={post.scheduledFor ?? ""}
        clientName={client.name}
        clientHeadline={client.roleHeadline}
      />
    </div>
  );
}
