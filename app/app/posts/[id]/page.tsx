import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { requireWorkspace } from "@/lib/auth";
import { POST_STATUS_LABELS } from "@/lib/post-status";
import { getPostForWorkspace } from "@/lib/posts";

export default async function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { workspace } = await requireWorkspace();

  const row = await getPostForWorkspace(id, workspace.id);
  if (!row) notFound();
  const { post, client } = row;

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

      {post.brief && (
        <div>
          <h2 className="text-sm font-medium text-muted-foreground">Brief</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{post.brief}</p>
        </div>
      )}

      <div>
        <h2 className="text-sm font-medium text-muted-foreground">Text</h2>
        <p className="mt-1 whitespace-pre-wrap text-sm">
          {post.currentText ?? "No draft text yet — the editor lands soon."}
        </p>
      </div>
    </div>
  );
}
