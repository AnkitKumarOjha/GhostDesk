export const POST_STATUSES = [
  "idea",
  "draft",
  "in_review",
  "approved",
  "published",
] as const;

export type PostStatus = (typeof POST_STATUSES)[number];

export const POST_STATUS_LABELS: Record<PostStatus, string> = {
  idea: "Idea",
  draft: "Draft",
  in_review: "In review",
  approved: "Approved",
  published: "Published",
};

export function isPostStatus(value: unknown): value is PostStatus {
  return (
    typeof value === "string" && POST_STATUSES.includes(value as PostStatus)
  );
}

/**
 * Kanban allows dragging anywhere, but a transition must change the status,
 * and the only way into `published` is "Mark as published" (sets
 * published_at), not a drag. (SPEC §4.12)
 */
export function canDragTo(from: PostStatus, to: PostStatus): boolean {
  if (from === to) return false;
  if (to === "published") return false;
  return true;
}
