// EXTRACTOR pass (SPEC §6.2): client_posts + tone quiz → voice spec JSON.
import { aiGenerateObject, type AiDeps } from "@/lib/ai";
import type { ToneQuiz } from "@/lib/tone-quiz";
import {
  buildExtractorPrompt,
  enforceVerbatim,
  EXTRACTOR_SYSTEM,
  mergeQuizIntoSpec,
  voiceSpecSchema,
  type VoiceSpec,
} from "@/lib/voice-spec";

export async function extractVoiceSpec(
  opts: {
    postTexts: string[];
    quiz: ToneQuiz | null;
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<VoiceSpec> {
  const result = await aiGenerateObject(
    {
      pass: "extract",
      system: EXTRACTOR_SYSTEM,
      prompt: buildExtractorPrompt(opts.postTexts, opts.quiz),
      schema: voiceSpecSchema,
      schemaName: "voice_spec",
      temperature: 0.2,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId, posts_count: opts.postTexts.length },
    },
    deps,
  );
  // Guarantee quoted examples are real, then fold in the quiz answers.
  return mergeQuizIntoSpec(
    enforceVerbatim(result.object, opts.postTexts),
    opts.quiz,
  );
}
