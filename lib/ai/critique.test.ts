import type { LanguageModelV3GenerateResult } from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BLACKLIST_RULES } from "@/lib/blacklist";
import { specFixture } from "@/lib/voice-spec.test";
import {
  critiquePost,
  critiqueSchema,
  mergeDeterministicHits,
  violationFromHit,
  type Critique,
} from "./critique";
import type { AiDeps } from "./index";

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

function mockDeps(model: MockLanguageModelV3): AiDeps {
  return {
    resolveModel: () => model,
    resolveEmbedding: () => {
      throw new Error("unused");
    },
    log: vi.fn(async () => {}) as unknown as AiDeps["log"],
    env: { AI_PROVIDER: "gemini", AI_MODEL_CRITIQUE: "critique-model" },
  };
}

const emptyCritique: Critique = {
  violations: [],
  voice_match_score: 80,
  rewrite_instructions: "none",
};

describe("critiqueSchema", () => {
  it("rejects unknown violation types and out-of-range scores", () => {
    expect(
      critiqueSchema.safeParse({
        ...emptyCritique,
        violations: [{ type: "typo", excerpt: "x", why: "y", fix: "z" }],
      }).success,
    ).toBe(false);
    expect(
      critiqueSchema.safeParse({ ...emptyCritique, voice_match_score: 120 })
        .success,
    ).toBe(false);
  });
});

describe("violationFromHit", () => {
  it("maps phrase hits to banned_word and structural hits to their type", () => {
    expect(
      violationFromHit({ rule: "delve", kind: "phrase", excerpt: "e", why: "w" })
        .type,
    ).toBe("banned_word");
    expect(
      violationFromHit({
        rule: "em_dash_overuse",
        kind: "structural",
        excerpt: "e",
        why: "w",
      }).type,
    ).toBe("ai_tell");
    expect(
      violationFromHit({
        rule: "hashtag_wall",
        kind: "structural",
        excerpt: "e",
        why: "w",
      }).type,
    ).toBe("structure");
  });
});

describe("mergeDeterministicHits", () => {
  const hit = {
    rule: "delve",
    kind: "phrase" as const,
    excerpt: "we delve into the data",
    why: "uses banned phrase “delve”",
  };

  it("appends hits the model missed", () => {
    const merged = mergeDeterministicHits(emptyCritique, [hit]);
    expect(merged.violations).toHaveLength(1);
    expect(merged.violations[0].type).toBe("banned_word");
  });

  it("does not duplicate hits the model already reported", () => {
    const critique: Critique = {
      ...emptyCritique,
      violations: [
        {
          type: "banned_word",
          excerpt: "we delve into the data",
          why: "delve is banned",
          fix: "we dig into the data",
        },
      ],
    };
    expect(mergeDeterministicHits(critique, [hit]).violations).toHaveLength(1);
  });
});

describe("critiquePost", () => {
  it("feeds code-detected hits to the model and merges them into the result", async () => {
    const model = new MockLanguageModelV3({
      doGenerate: jsonResult(emptyCritique),
    });
    const result = await critiquePost(
      {
        draft: "Let's delve into growth.\n\nThoughts?",
        spec: specFixture(),
        blacklistRules: DEFAULT_BLACKLIST_RULES,
        workspaceId: "ws-1",
        clientId: "c-1",
      },
      mockDeps(model),
    );

    const types = result.violations.map((violation) => violation.type).sort();
    expect(types).toEqual(["ai_tell", "banned_word"]);
    expect(result.voice_match_score).toBe(80);

    const userMessage = model.doGenerateCalls[0].prompt.find(
      (message) => message.role === "user",
    );
    const promptText = JSON.stringify(userMessage);
    expect(promptText).toContain("CODE-DETECTED VIOLATIONS");
    expect(promptText).toContain("delve");
    expect(promptText).toContain("thoughts_ending");
  });
});
