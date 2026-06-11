"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { movePostAction } from "@/app/app/posts/actions";
import { cn } from "@/lib/utils";
import {
  POST_STATUSES,
  POST_STATUS_LABELS,
  type PostStatus,
} from "@/lib/post-status";

export type KanbanPost = {
  id: string;
  status: PostStatus;
  brief: string | null;
  currentText: string | null;
  scheduledFor: string | null;
  charCount: number | null;
};

function cardTitle(post: KanbanPost): string {
  const source = post.currentText || post.brief || "Untitled";
  const firstLine = source.split("\n")[0];
  return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
}

export function KanbanBoard({ posts }: { posts: KanbanPost[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [dragOver, setDragOver] = useState<PostStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleDrop(event: React.DragEvent, to: PostStatus) {
    event.preventDefault();
    setDragOver(null);
    const postId = event.dataTransfer.getData("text/plain");
    if (!postId) return;
    setError(null);
    startTransition(async () => {
      const result = await movePostAction(postId, to);
      if (result?.error) setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div
        className={cn(
          "grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5",
          isPending && "opacity-60",
        )}
      >
        {POST_STATUSES.map((status) => {
          const columnPosts = posts.filter((post) => post.status === status);
          return (
            <div
              key={status}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(status);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => handleDrop(event, status)}
              className={cn(
                "flex min-h-40 flex-col gap-2 rounded-lg border bg-muted/30 p-2",
                dragOver === status && "border-primary bg-muted/60",
              )}
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {POST_STATUS_LABELS[status]}
                </span>
                <span className="text-xs text-muted-foreground">
                  {columnPosts.length}
                </span>
              </div>
              {columnPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`/app/posts/${post.id}`}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", post.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  className="cursor-grab rounded-md border bg-background p-2 text-sm shadow-xs hover:border-primary/50 active:cursor-grabbing"
                >
                  <p className="break-words">{cardTitle(post)}</p>
                  <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                    {post.scheduledFor ? (
                      <span>{post.scheduledFor}</span>
                    ) : (
                      <span />
                    )}
                    {post.charCount != null && <span>{post.charCount}ch</span>}
                  </div>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
