import Link from "next/link";
import { notFound } from "next/navigation";
import { PostEditor } from "@/components/posts/post-editor";
import { Badge } from "@/components/ui/badge";
import { requireWorkspace } from "@/lib/auth";
import { POST_STATUS_LABELS } from "@/lib/post-status";
import { getPostForWorkspace } from "@/lib/posts";
import { updatePostContentAction } from "../actions";

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { saved, error } = await searchParams;
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(id, workspace.id);
  if (!row) notFound();
  const { post, client } = row;

  const saveAction = updatePostContentAction.bind(null, post.id);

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
      {error === "invalid" && (
        <p className="text-sm text-destructive" role="alert">
          Couldn&apos;t save — please check the fields and try again.
        </p>
      )}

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
