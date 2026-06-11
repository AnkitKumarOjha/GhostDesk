export const LINKEDIN_CHAR_LIMIT = 3000;

/**
 * Character count the way LinkedIn counts: unicode code points, line breaks
 * included.
 */
export function countPostChars(text: string): number {
  return [...text].length;
}
