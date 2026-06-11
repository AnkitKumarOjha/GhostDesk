// Flywheel capture helpers (SPEC §4.8): turn a word-level diff between the
// AI draft and the human-edited sent text into a storable raw diff and an
// edit-volume ratio for the edits_per_draft event.
import type { DiffSegment } from "@/lib/diff";

/**
 * Compact wdiff-style inline rendering: deletions as [-...-], insertions as
 * {+...+}, unchanged text verbatim. Round-trips all content, stays readable
 * for both the tune-up LLM and a human scanning edit_diffs rows.
 */
export function renderRawDiff(segments: DiffSegment[]): string {
  return segments
    .map((segment) =>
      segment.type === "equal"
        ? segment.text
        : segment.type === "remove"
          ? `[-${segment.text}-]`
          : `{+${segment.text}+}`,
    )
    .join("");
}

/** Share of the draft that was touched: (chars added + removed) / draft size. */
export function changedCharsRatio(
  segments: DiffSegment[],
  draftLength: number,
): number {
  if (draftLength <= 0) return 0;
  const changed = segments
    .filter((segment) => segment.type !== "equal")
    .reduce((total, segment) => total + segment.text.length, 0);
  return Math.round((changed / draftLength) * 100) / 100;
}
