// Voice ingestion helpers (SPEC §4.4): bulk paste splits on a delimiter line.

/** A line containing only dashes (3+) separates posts in a bulk paste. */
const DELIMITER_LINE = /^[ \t]*-{3,}[ \t]*$/m;

export const MAX_POSTS_PER_PASTE = 50;
export const MAX_VOICE_POST_LENGTH = 6000;

export function splitBulkPosts(raw: string): string[] {
  return raw
    .replace(/\r\n/g, "\n")
    .split(DELIMITER_LINE)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}
