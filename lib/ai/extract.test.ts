import type { LanguageModelV3GenerateResult } from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { specFixture } from "@/lib/voice-spec.test";
import type { AiDeps } from "./index";
import { extractVoiceSpec } from "./extract";

function jsonResult(object: unknown): LanguageModelV3GenerateResult {
  return {
    content: [{ type: "text", text: JSON.stringify(object) }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: undefined },
      outputTokens: { total: 5, text: 5, reasoning: undefined },
    },
    warnings: [],
  };
}

describe("extractVoiceSpec", () => {
  it("runs the extract pass, enforces verbatim quotes, and merges the quiz", async () => {
    const posts = ["Everyone tells you to post daily. They're wrong."];
    const raw = specFixture({
      hooks: [
        {
          pattern: "contrarian opener",
          examples: [
            "Everyone tells you to post daily. They're wrong.",
            "Invented example that is not in any post.",
          ],
        },
      ],
      vocabulary: {
        signature_phrases: ["not a real quote either"],
        banned_words: ["synergy"],
      },
    });
    const model = new MockLanguageModelV3({ doGenerate: jsonResult(raw) });
    const log = vi.fn(async () => {});
    const deps: AiDeps = {
      resolveModel: () => model,
      resolveEmbedding: () => {
        throw new Error("unused");
      },
      log: log as unknown as AiDeps["log"],
      env: { AI_PROVIDER: "gemini", AI_MODEL_EXTRACT: "extract-model" },
    };

    const spec = await extractVoiceSpec(
      {
        postTexts: posts,
        quiz: {
          opinions: null,
          neverUse: "rockstar",
          sentenceStyle: null,
          emojiPolicy: null,
          emojiWhich: null,
          postEndings: null,
        },
        workspaceId: "ws-1",
        clientId: "client-1",
      },
      deps,
    );

    expect(spec.hooks).toHaveLength(1);
    expect(spec.hooks[0].examples).toEqual([
      "Everyone tells you to post daily. They're wrong.",
    ]);
    expect(spec.vocabulary.signature_phrases).toEqual([]);
    expect(spec.vocabulary.banned_words).toEqual(["synergy", "rockstar"]);

    const [name, eventOpts] = log.mock.calls[0] as unknown as [
      string,
      { meta: Record<string, unknown> },
    ];
    expect(name).toBe("ai_call");
    expect(eventOpts.meta).toMatchObject({
      pass: "extract",
      model: "extract-model",
      client_id: "client-1",
      posts_count: 1,
    });
  });
});
