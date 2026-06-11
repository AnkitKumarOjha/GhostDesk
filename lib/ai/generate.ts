// Generation chain (SPEC §4.7, §6.2): retrieve → DRAFT → CRITIQUE → REWRITE.
// Returns the final text plus the critique notes for the "what the voice
// check fixed" panel. 1 or 3 variants (default 1 to save tokens).
import {
  matchBlacklist,
  type BlacklistRule,
} from "@/lib/blacklist";
import type { VoiceSpec } from "@/lib/voice-spec";
import type { AiDeps } from "./index";
import { critiquePost, violationFromHit, type Critique } from "./critique";
import { draftPost } from "./draft";
import { rewritePost } from "./rewrite";

export interface GenerateOptions {
  spec: VoiceSpec;
  exemplars: string[];
  blacklistRules: BlacklistRule[];
  brief: string;
  angle?: string | null;
  lengthTarget?: number | null;
  workspaceId?: string | null;
  clientId?: string;
}

export interface GeneratedVariant {
  /** Final text after the voice check (what goes into current_text). */
  text: string;
  charCount: number;
  /** The raw DRAFT-pass output (stored as ai_draft_text for the flywheel). */
  draftText: string;
  /** Critique of the draft — powers "what the voice check fixed". */
  critique: Critique;
  rewritten: boolean;
  model: string;
}

export async function generateVariant(
  opts: GenerateOptions,
  deps?: AiDeps,
): Promise<GeneratedVariant> {
  const draft = await draftPost(opts, deps);

  const critique = await critiquePost(
    {
      draft: draft.text,
      spec: opts.spec,
      blacklistRules: opts.blacklistRules,
      workspaceId: opts.workspaceId,
      clientId: opts.clientId,
    },
    deps,
  );

  let text = draft.text;
  let rewritten = false;

  if (critique.violations.length > 0) {
    text = (await rewritePost({ ...opts, draft: text, critique }, deps)).text;
    rewritten = true;

    // The rewrite must not leave (or reintroduce) deterministic blacklist
    // hits. One bounded follow-up rewrite targets just the leftovers.
    const remaining = matchBlacklist(text, opts.blacklistRules, {
      clientBannedPhrases: opts.spec.vocabulary.banned_words,
      clientWritesOneLinePerSentence:
        opts.spec.sentence_stats.paragraph_style === "one_line",
    });
    if (remaining.length > 0) {
      const followUp: Critique = {
        violations: remaining.map(violationFromHit),
        voice_match_score: critique.voice_match_score,
        rewrite_instructions:
          "Remove the remaining banned phrases and patterns listed. Change nothing else.",
      };
      text = (
        await rewritePost({ ...opts, draft: text, critique: followUp }, deps)
      ).text;
    }
  }

  return {
    text,
    charCount: text.length,
    draftText: draft.text,
    critique,
    rewritten,
    model: draft.model,
  };
}

export async function generateVariants(
  opts: GenerateOptions & { variants: number },
  deps?: AiDeps,
): Promise<GeneratedVariant[]> {
  const count = opts.variants === 3 ? 3 : 1;
  // Parallel: 3 chains × 2–3 calls each stays inside free-tier rate limits
  // and keeps the action under serverless timeouts.
  return Promise.all(
    Array.from({ length: count }, () => generateVariant(opts, deps)),
  );
}
