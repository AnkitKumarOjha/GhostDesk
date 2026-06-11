// CRITIQUE pass (SPEC §6.2): draft + voice spec + blacklist → JSON violations,
// voice_match_score 0–100, rewrite_instructions. Deterministic blacklist hits
// (lib/blacklist) are computed in code, shown to the model, and merged back
// into the output afterwards — the model can't miss them.
import { z } from "zod";
import { aiGenerateObject, type AiDeps } from "@/lib/ai";
import {
  matchBlacklist,
  type BlacklistHit,
  type BlacklistRule,
} from "@/lib/blacklist";
import type { VoiceSpec } from "@/lib/voice-spec";
import { renderVoiceSpecCompact } from "./draft";

export const critiqueSchema = z.object({
  violations: z.array(
    z.object({
      type: z.enum(["ai_tell", "banned_word", "voice_mismatch", "structure"]),
      excerpt: z.string(),
      why: z.string(),
      fix: z.string(),
    }),
  ),
  voice_match_score: z.number().min(0).max(100),
  rewrite_instructions: z.string(),
});

export type Critique = z.infer<typeof critiqueSchema>;
export type Violation = Critique["violations"][number];

const STRUCTURAL_TYPE: Record<string, Violation["type"]> = {
  not_just_x_its_y: "ai_tell",
  parallel_triad: "ai_tell",
  thoughts_ending: "ai_tell",
  em_dash_overuse: "ai_tell",
  emoji_bullet_spam: "structure",
  hashtag_wall: "structure",
  one_line_per_sentence: "structure",
};

export function violationFromHit(hit: BlacklistHit): Violation {
  return {
    type: hit.kind === "phrase" ? "banned_word" : (STRUCTURAL_TYPE[hit.rule] ?? "structure"),
    excerpt: hit.excerpt,
    why: hit.why,
    fix:
      hit.kind === "phrase"
        ? `Remove or replace “${hit.rule}” with how this client actually talks.`
        : "Restructure to remove this pattern while keeping the meaning.",
  };
}

/**
 * Guarantees every code-detected hit appears in the final violations, without
 * duplicating ones the model already reported (matched by banned rule name or
 * overlapping excerpt).
 */
export function mergeDeterministicHits(
  critique: Critique,
  hits: BlacklistHit[],
): Critique {
  const merged = [...critique.violations];
  for (const hit of hits) {
    const already = merged.some(
      (violation) =>
        violation.excerpt.toLowerCase().includes(hit.rule.toLowerCase()) ||
        hit.excerpt.toLowerCase().includes(violation.excerpt.toLowerCase().slice(0, 40)) ||
        violation.why.toLowerCase().includes(hit.rule.toLowerCase()),
    );
    if (!already) merged.push(violationFromHit(hit));
  }
  return { ...critique, violations: merged };
}

export const CRITIQUE_SYSTEM = `You are a strict voice-fidelity reviewer for ghostwritten LinkedIn posts. Score how well a draft matches the client's voice spec and list concrete violations.

Violation types:
- ai_tell: phrasing or constructions typical of AI writing
- banned_word: words/phrases on the banned list
- voice_mismatch: tone, sentence rhythm, vocabulary, or stance unlike this client
- structure: formatting/structure unlike this client (paragraphing, lists, hashtags, emojis)

Rules:
- excerpt must be quoted verbatim from the draft; fix must be a concrete replacement or instruction, not generic advice.
- Include every code-detected violation you are given, with a proper fix.
- voice_match_score: 0-100 where 100 reads exactly like the client wrote it. Be harsh: a generic post that breaks no rules is at most 60.
- rewrite_instructions: a short imperative list the rewriter can apply in one pass.`;

export function buildCritiquePrompt(opts: {
  draft: string;
  spec: VoiceSpec;
  blacklistPhrases: string[];
  detectedHits: BlacklistHit[];
}): string {
  const detected =
    opts.detectedHits.length > 0
      ? opts.detectedHits
          .map((hit) => `- [${hit.kind}] ${hit.rule}: ${hit.excerpt} (${hit.why})`)
          .join("\n")
      : "none";
  return `${renderVoiceSpecCompact(opts.spec)}

GLOBAL AI-TELL BLACKLIST (banned for every client):
${opts.blacklistPhrases.join("; ")}

CODE-DETECTED VIOLATIONS (must appear in your output):
${detected}

DRAFT TO REVIEW:
${opts.draft}`;
}

export async function critiquePost(
  opts: {
    draft: string;
    spec: VoiceSpec;
    blacklistRules: BlacklistRule[];
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<Critique> {
  const detectedHits = matchBlacklist(opts.draft, opts.blacklistRules, {
    clientBannedPhrases: opts.spec.vocabulary.banned_words,
    clientWritesOneLinePerSentence:
      opts.spec.sentence_stats.paragraph_style === "one_line",
  });

  const result = await aiGenerateObject(
    {
      pass: "critique",
      system: CRITIQUE_SYSTEM,
      prompt: buildCritiquePrompt({
        draft: opts.draft,
        spec: opts.spec,
        blacklistPhrases: opts.blacklistRules
          .filter((rule) => rule.kind === "phrase")
          .map((rule) => rule.phrase),
        detectedHits,
      }),
      schema: critiqueSchema,
      schemaName: "critique",
      temperature: 0.2,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId, detected_hits: detectedHits.length },
    },
    deps,
  );

  return mergeDeterministicHits(result.object, detectedHits);
}
