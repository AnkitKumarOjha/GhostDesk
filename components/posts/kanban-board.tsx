"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { movePostAction } from "@/app/app/posts/actions";
import { cn } from "@/lib/utils";
import {
  canDragTo,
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
  const [, startTransition] = useTransition();
  const [dragOver, setDragOver] = useState<PostStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Optimistic move so the card jumps columns instantly; the server action
  // reconciles on refresh (and reverts the optimistic state on error).
  const [optimisticPosts, applyMove] = useOptimistic(
    posts,
    (state, move: { id: string; to: PostStatus }) =>
      state.map((post) =>
        post.id === move.id ? { ...post, status: move.to } : post,
      ),
  );

  function handleDrop(event: React.DragEvent, to: PostStatus) {
    event.preventDefault();
    setDragOver(null);
    const postId = event.dataTransfer.getData("text/plain");
    if (!postId) return;
    const post = posts.find((p) => p.id === postId);
    setError(null);
    if (!post || post.status === to) return;
    if (!canDragTo(post.status, to)) {
      setError(
        to === "published"
          ? "Use “Mark as published” in the queue to publish."
          : "That move isn't allowed.",
      );
      return;
    }
    startTransition(async () => {
      applyMove({ id: postId, to });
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {POST_STATUSES.map((status) => {
          const columnPosts = optimisticPosts.filter(
            (post) => post.status === status,
          );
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
