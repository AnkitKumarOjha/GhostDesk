export const LINKEDIN_CHAR_LIMIT = 3000;

/**
 * Character count the way LinkedIn counts: unicode code points, line breaks
 * included.
 */
export function countPostChars(text: string): number {
  return [...text].length;
}

/**
 * Prepares post text for the clipboard: exact \n line breaks, no markdown.
 * LinkedIn's composer treats markdown as literal characters, so any stray
 * markdown from AI drafts is stripped rather than pasted. (SPEC §4.12)
 */
export function copyPostText(text: string): string {
  let result = text.replace(/\r\n/g, "\n");
  // [text](url) → text (url)
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
  // **bold** / __bold__
  result = result.replace(/\*\*([^*]+)\*\*/g, "$1");
  result = result.replace(/__([^_]+)__/g, "$1");
  // *italic* (not part of **) and _italic_ only as whole words, so
  // snake_case identifiers survive
  result = result.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "$1");
  result = result.replace(/(^|\s)_([^_\n]+)_(?=\s|$)/gm, "$1$2");
  // # headers and `inline code`
  result = result.replace(/^#{1,6}\s+/gm, "");
  result = result.replace(/`([^`]+)`/g, "$1");
  // trailing whitespace at the very end only; internal blank lines stay
  result = result.replace(/\s+$/, "");
  return result;
}

/**
 * Splits post text into paragraphs for per-paragraph approval comments:
 * blank-line-separated blocks, falling back to single lines for posts written
 * one-line-per-sentence. (SPEC §4.10)
 */
export function splitIntoParagraphs(text: string): string[] {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length > 1) return blocks;
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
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
