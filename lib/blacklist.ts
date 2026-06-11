// AI-tell blacklist (SPEC §6.2): phrase rules + structural rules. Rules live
// in the ai_blacklist table (admin-editable); this module holds the canonical
// seed, the pure matcher, and the DB loader. Per-client banned phrases from
// the tone quiz are merged in at match time.
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { aiBlacklist } from "@/db/schema";

export type BlacklistKind = "phrase" | "structural";

export interface BlacklistRule {
  phrase: string; // literal phrase, or a structural rule key
  kind: BlacklistKind;
}

export interface BlacklistHit {
  rule: string;
  kind: BlacklistKind;
  excerpt: string;
  why: string;
}

/** Seed phrases per SPEC §6.2 ("leverage" is listed as verb; we match all uses). */
export const SEED_PHRASES = [
  "delve",
  "tapestry",
  "game-changer",
  "unlock",
  "unleash",
  "elevate",
  "harness",
  "leverage",
  "seamless",
  "robust",
  "navigate the landscape",
  "in today's fast-paced world",
  "let that sink in",
  "here's the kicker",
  "dive deep",
  "skyrocket",
  "revolutionize",
  "i'm humbled",
] as const;

interface StructuralRule {
  key: string;
  why: string;
  /** Returns the offending excerpt, or null when the rule doesn't fire. */
  detect: (text: string) => string | null;
}

function excerptAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 30);
  const end = Math.min(text.length, index + length + 30);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return prefix + text.slice(start, end).replace(/\s*\n+\s*/g, " ").trim() + suffix;
}

/** Lines that start with an emoji — three or more is bullet spam. */
function detectEmojiBulletSpam(text: string): string | null {
  const lines = text.split("\n").map((line) => line.trim());
  const emojiLines = lines.filter((line) =>
    /^\p{Extended_Pictographic}/u.test(line),
  );
  return emojiLines.length >= 3 ? emojiLines.slice(0, 3).join(" / ") : null;
}

function detectHashtagWall(text: string): string | null {
  const hashtags = text.match(/#[\p{L}0-9_]+/gu) ?? [];
  return hashtags.length > 3 ? hashtags.join(" ") : null;
}

function detectThoughtsEnding(text: string): string | null {
  return /\bthoughts\?\s*$/i.test(text.trim())
    ? text.trim().slice(-40)
    : null;
}

function detectEmDashOveruse(text: string): string | null {
  const count = (text.match(/—/g) ?? []).length;
  return count > 2 ? `${count} em dashes in one post` : null;
}

/** Approximate: 3 consecutive short sentences opening with the same word. */
function detectParallelTriad(text: string): string | null {
  const sentences = (text.match(/[^.!?\n]+[.!?]+/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  for (let i = 0; i + 2 < sentences.length; i++) {
    const triple = sentences.slice(i, i + 3);
    const firstWords = triple.map((s) => s.split(/\s+/)[0]?.toLowerCase());
    const short = triple.every((s) => s.split(/\s+/).length <= 7);
    if (firstWords[0] && short && firstWords.every((w) => w === firstWords[0])) {
      return triple.join(" ");
    }
  }
  return null;
}

function detectNotJustXItsY(text: string): string | null {
  const match = text.match(/\bit['’]?s not just\b[^.!?\n]{0,100}\bit['’]?s\b/i);
  return match ? excerptAround(text, match.index ?? 0, match[0].length) : null;
}

/**
 * Approximate: 6+ non-empty lines where ≥80% are exactly one short sentence.
 * Skipped when the client genuinely writes this way (voice spec flag).
 */
function detectOneLinePerSentence(text: string): string | null {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 6) return null;
  const singleSentenceLines = lines.filter(
    (line) => line.length <= 120 && /^[^.!?]*[.!?…]+["')\]]*$/.test(line),
  );
  return singleSentenceLines.length / lines.length >= 0.8
    ? `${singleSentenceLines.length} of ${lines.length} lines are single sentences`
    : null;
}

export const STRUCTURAL_RULES: StructuralRule[] = [
  {
    key: "not_just_x_its_y",
    why: "“It's not just X, it's Y” is a classic AI-tell construction",
    detect: detectNotJustXItsY,
  },
  {
    key: "parallel_triad",
    why: "perfectly parallel triads read as AI-generated (approximate check)",
    detect: detectParallelTriad,
  },
  {
    key: "emoji_bullet_spam",
    why: "three or more emoji-bullet lines is AI-tell formatting",
    detect: detectEmojiBulletSpam,
  },
  {
    key: "hashtag_wall",
    why: "more than 3 hashtags is a hashtag wall",
    detect: detectHashtagWall,
  },
  {
    key: "thoughts_ending",
    why: "ending the post with “Thoughts?” is an AI-tell sign-off",
    detect: detectThoughtsEnding,
  },
  {
    key: "em_dash_overuse",
    why: "more than 2 em dashes per post is an AI-tell",
    detect: detectEmDashOveruse,
  },
  {
    key: "one_line_per_sentence",
    why: "every sentence on its own line (client doesn't write this way)",
    detect: detectOneLinePerSentence,
  },
];

/** Full seed: what migration 0005 inserts and what evals fall back to. */
export const DEFAULT_BLACKLIST_RULES: BlacklistRule[] = [
  ...SEED_PHRASES.map((phrase): BlacklistRule => ({ phrase, kind: "phrase" })),
  ...STRUCTURAL_RULES.map(
    (rule): BlacklistRule => ({ phrase: rule.key, kind: "structural" }),
  ),
];

/**
 * Word-boundary, case-insensitive phrase regex. Spaces/hyphens are
 * interchangeable, apostrophes match straight or curly, and the last word may
 * take a simple s/es/ed/ing suffix (catches "unlocks", "skyrocketed").
 */
function phraseRegex(phrase: string): RegExp {
  const escaped = phrase
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/['’]/g, "['’]")
    .replace(/[\s-]+/g, "[\\s-]+");
  return new RegExp(`\\b${escaped}(?:s|es|ed|ing)?\\b`, "iu");
}

export interface MatchBlacklistOptions {
  /** Per-client banned phrases (tone quiz Q2), merged with global phrase rules. */
  clientBannedPhrases?: string[];
  /** Voice spec flag: the client genuinely writes one sentence per line. */
  clientWritesOneLinePerSentence?: boolean;
}

export function matchBlacklist(
  text: string,
  rules: BlacklistRule[] = DEFAULT_BLACKLIST_RULES,
  options: MatchBlacklistOptions = {},
): BlacklistHit[] {
  const hits: BlacklistHit[] = [];

  const seen = new Set<string>();
  const phrases: string[] = [];
  for (const candidate of [
    ...rules.filter((rule) => rule.kind === "phrase").map((rule) => rule.phrase),
    ...(options.clientBannedPhrases ?? []),
  ]) {
    const key = candidate.trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      phrases.push(candidate.trim());
    }
  }

  for (const phrase of phrases) {
    const match = text.match(phraseRegex(phrase));
    if (match) {
      hits.push({
        rule: phrase,
        kind: "phrase",
        excerpt: excerptAround(text, match.index ?? 0, match[0].length),
        why: `uses banned phrase “${phrase}”`,
      });
    }
  }

  const enabledStructural = new Set(
    rules.filter((rule) => rule.kind === "structural").map((rule) => rule.phrase),
  );
  for (const rule of STRUCTURAL_RULES) {
    if (!enabledStructural.has(rule.key)) continue;
    if (
      rule.key === "one_line_per_sentence" &&
      options.clientWritesOneLinePerSentence
    ) {
      continue;
    }
    const excerpt = rule.detect(text);
    if (excerpt) {
      hits.push({ rule: rule.key, kind: "structural", excerpt, why: rule.why });
    }
  }

  return hits;
}

/** Active rules from the DB; falls back to the seed when the table is empty. */
export async function loadBlacklistRules(): Promise<BlacklistRule[]> {
  const rows = await getDb()
    .select({ phrase: aiBlacklist.phrase, kind: aiBlacklist.kind })
    .from(aiBlacklist)
    .where(eq(aiBlacklist.active, true));
  if (rows.length === 0) return DEFAULT_BLACKLIST_RULES;
  return rows.map((row) => ({
    phrase: row.phrase,
    kind: row.kind === "structural" ? "structural" : "phrase",
  }));
}
