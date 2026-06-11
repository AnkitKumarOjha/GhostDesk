// REWRITE pass (SPEC §6.2): applies the critique to the draft. Uses the same
// cacheable system prefix as the DRAFT pass (voice spec + exemplars + rules).
import { aiGenerateText, type AiDeps } from "@/lib/ai";
import type { VoiceSpec } from "@/lib/voice-spec";
import type { Critique } from "./critique";
import {
  buildDraftSystem,
  cleanDraftOutput,
  LINKEDIN_CHAR_LIMIT,
} from "./draft";

export function buildRewritePrompt(draft: string, critique: Critique): string {
  const violations =
    critique.violations.length > 0
      ? critique.violations
          .map(
            (violation) =>
              `- [${violation.type}] "${violation.excerpt}": ${violation.why} → fix: ${violation.fix}`,
          )
          .join("\n")
      : "none";
  return `Here is a draft post and the voice-check results.

DRAFT:
${draft}

VIOLATIONS TO FIX:
${violations}

REWRITE INSTRUCTIONS:
${critique.rewrite_instructions}

Rewrite the post applying every fix while keeping the message, structure, and anything that already sounds like the client. Output the post text only.`;
}

export interface RewriteResult {
  text: string;
  charCount: number;
  overLimit: boolean;
}

export async function rewritePost(
  opts: {
    draft: string;
    critique: Critique;
    spec: VoiceSpec;
    exemplars: string[];
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<RewriteResult> {
  const result = await aiGenerateText(
    {
      // The rewrite is generation work — it runs on the draft-pass model.
      pass: "draft",
      system: buildDraftSystem(opts.spec, opts.exemplars),
      prompt: buildRewritePrompt(opts.draft, opts.critique),
      temperature: 0.5,
      maxOutputTokens: 2048,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId, step: "rewrite" },
    },
    deps,
  );
  const text = cleanDraftOutput(result.text);
  return {
    text,
    charCount: text.length,
    overLimit: text.length > LINKEDIN_CHAR_LIMIT,
  };
}
