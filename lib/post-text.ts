export const LINKEDIN_CHAR_LIMIT = 3000;

/**
 * Character count the way LinkedIn counts: unicode code points, line breaks
 * included.
 */
export function countPostChars(text: string): number {
  return [...text].length;
}

// LinkedIn's mobile feed truncation is not public; these limits approximate
// it (and the UI labels the preview as approximate). (SPEC §4.10)
export const MOBILE_PREVIEW_CHAR_LIMIT = 140;
export const MOBILE_PREVIEW_LINE_LIMIT = 3;

/**
 * Approximates what shows above LinkedIn's "...see more" on mobile: at most
 * the first 3 lines and at most ~140 characters, whichever cuts first.
 */
export function truncateForMobilePreview(text: string): {
  text: string;
  isTruncated: boolean;
} {
  const lines = text.split("\n");
  const keptLines = lines.slice(0, MOBILE_PREVIEW_LINE_LIMIT);
  let kept = keptLines.join("\n");
  let isTruncated = lines.length > MOBILE_PREVIEW_LINE_LIMIT;

  const chars = [...kept];
  if (chars.length > MOBILE_PREVIEW_CHAR_LIMIT) {
    kept = chars.slice(0, MOBILE_PREVIEW_CHAR_LIMIT).join("").trimEnd();
    isTruncated = true;
  }

  return { text: kept, isTruncated };
}
