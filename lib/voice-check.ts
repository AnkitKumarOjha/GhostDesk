// Inline voice-check flags (SPEC §4.7): split post text into segments so the
// UI can highlight violation excerpts in place. Pure and testable.

export interface TextSegment {
  text: string;
  flagged: boolean;
  why?: string;
}

interface ExcerptFlag {
  excerpt: string;
  why: string;
}

/** Critique excerpts may carry context ellipses from the matcher; strip them. */
function coreOf(excerpt: string): string {
  return excerpt.replace(/^…/, "").replace(/…$/, "").trim();
}

/**
 * Marks the first occurrence of each violation excerpt in the text. Excerpts
 * that don't appear (e.g. the critique ran against an earlier draft) are
 * skipped. Overlapping ranges are merged into the earlier flag.
 */
export function highlightExcerpts(
  text: string,
  flags: ExcerptFlag[],
): TextSegment[] {
  const lower = text.toLowerCase();
  const ranges: { start: number; end: number; why: string }[] = [];

  for (const flag of flags) {
    const needle = coreOf(flag.excerpt).toLowerCase();
    if (needle.length === 0) continue;
    const start = lower.indexOf(needle);
    if (start === -1) continue;
    const end = start + needle.length;
    const overlaps = ranges.some(
      (range) => start < range.end && end > range.start,
    );
    if (!overlaps) ranges.push({ start, end, why: flag.why });
  }

  ranges.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ text: text.slice(cursor, range.start), flagged: false });
    }
    segments.push({
      text: text.slice(range.start, range.end),
      flagged: true,
      why: range.why,
    });
    cursor = range.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), flagged: false });
  }
  return segments;
}
