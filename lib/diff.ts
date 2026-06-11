// Word-level diff for showing "what changed" between two versions of a post.
// Tokenizes into words + whitespace (whitespace kept as tokens so output
// reconstructs exactly), then runs a classic LCS to derive add/remove/equal
// segments. Pure and synchronous — small inputs (a LinkedIn post), so the
// O(n*m) table is fine.

export type DiffSegment = {
  type: "equal" | "add" | "remove";
  text: string;
};

function tokenize(text: string): string[] {
  // Split into runs of whitespace and runs of non-whitespace, keeping both.
  return text.match(/\s+|\S+/g) ?? [];
}

export function diffWords(before: string, after: string): DiffSegment[] {
  const a = tokenize(before);
  const b = tokenize(after);
  const n = a.length;
  const m = b.length;

  // LCS length table.
  const lcs: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] =
        a[i] === b[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  // Walk the table to produce segments, coalescing consecutive same-type runs.
  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      raw.push({ type: "equal", text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      raw.push({ type: "remove", text: a[i] });
      i++;
    } else {
      raw.push({ type: "add", text: b[j] });
      j++;
    }
  }
  while (i < n) raw.push({ type: "remove", text: a[i++] });
  while (j < m) raw.push({ type: "add", text: b[j++] });

  // Coalesce adjacent segments of the same type for cleaner rendering.
  const merged: DiffSegment[] = [];
  for (const seg of raw) {
    const last = merged[merged.length - 1];
    if (last && last.type === seg.type) last.text += seg.text;
    else merged.push({ ...seg });
  }
  return merged;
}

/** True when the two versions differ in any non-trivial way. */
export function hasChanges(before: string, after: string): boolean {
  return before !== after;
}
