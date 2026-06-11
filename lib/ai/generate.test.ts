import type { LanguageModelV3GenerateResult } from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BLACKLIST_RULES } from "@/lib/blacklist";
import { specFixture } from "@/lib/voice-spec.test";
import type { Critique } from "./critique";
import { generateVariant, generateVariants } from "./generate";
import type { AiDeps } from "./index";

function textResult(text: string): LanguageModelV3GenerateResult {
  return {
    content: [{ type: "text", text }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: undefined },
      outputTokens: { total: 5, text: 5, reasoning: undefined },
    },
    warnings: [],
  };
}

const cleanCritique: Critique = {
  violations: [],
  voice_match_score: 92,
  rewrite_instructions: "none",
};

const dirtyCritique: Critique = {
  violations: [
    {
      type: "banned_word",
      excerpt: "delve",
      why: "banned",
      fix: "dig",
    },
  ],
  voice_match_score: 55,
  rewrite_instructions: "Replace banned words.",
};

/** Returns each result in order (the SDK mock's array mode is off by one). */
function sequence(results: LanguageModelV3GenerateResult[]) {
  let call = 0;
  return async () => results[Math.min(call++, results.length - 1)];
}

/**
 * Routes draft-model and critique-model calls to separate mocks. Draft and
 * rewrite share the draft model; sequential outputs come from `draftOutputs`.
 */
function chainDeps(draftOutputs: string[], critiques: Critique[]) {
  const draftModel = new MockLanguageModelV3({
    doGenerate: sequence(draftOutputs.map(textResult)),
  });
  const critiqueModel = new MockLanguageModelV3({
    doGenerate: sequence(
      critiques.map((critique) => textResult(JSON.stringify(critique))),
    ),
  });
  const deps: AiDeps = {
    resolveModel: (_provider, modelId) =>
      modelId === "critique-model" ? critiqueModel : draftModel,
    resolveEmbedding: () => {
      throw new Error("unused");
    },
    log: vi.fn(async () => {}) as unknown as AiDeps["log"],
    env: {
      AI_PROVIDER: "gemini",
      AI_MODEL_DRAFT: "draft-model",
      AI_MODEL_CRITIQUE: "critique-model",
    },
  };
  return { deps, draftModel, critiqueModel };
}

const baseOptions = {
  spec: specFixture(),
  exemplars: ["real post"],
  blacklistRules: DEFAULT_BLACKLIST_RULES,
  brief: "why we raised prices",
  clientId: "c-1",
  workspaceId: "ws-1",
};

describe("generateVariant", () => {
  it("skips the rewrite when the critique is clean", async () => {
    const { deps, draftModel } = chainDeps(["A clean draft."], [cleanCritique]);
    const variant = await generateVariant(baseOptions, deps);
    expect(variant.text).toBe("A clean draft.");
    expect(variant.draftText).toBe("A clean draft.");
    expect(variant.rewritten).toBe(false);
    expect(variant.model).toBe("draft-model");
    expect(draftModel.doGenerateCalls).toHaveLength(1);
  });

  it("rewrites when the critique finds violations and keeps the original as draftText", async () => {
    const { deps, draftModel } = chainDeps(
      ["Let me delve into pricing.", "Let me dig into pricing."],
      [dirtyCritique],
    );
    const variant = await generateVariant(baseOptions, deps);
    expect(variant.draftText).toBe("Let me delve into pricing.");
    expect(variant.text).toBe("Let me dig into pricing.");
    expect(variant.rewritten).toBe(true);
    expect(variant.critique.violations).toHaveLength(1);
    expect(draftModel.doGenerateCalls).toHaveLength(2);
  });

  it("runs one bounded follow-up rewrite if deterministic hits remain", async () => {
    const { deps, draftModel } = chainDeps(
      [
        "Let me delve into pricing.",
        "Still going to delve here.", // rewrite #1 leaves a banned word
        "Now it is clean.",
      ],
      [dirtyCritique],
    );
    const variant = await generateVariant(baseOptions, deps);
    expect(variant.text).toBe("Now it is clean.");
    expect(draftModel.doGenerateCalls).toHaveLength(3);
  });
});

describe("generateVariants", () => {
  it("produces 3 variants when asked, 1 otherwise", async () => {
    const three = chainDeps(
      ["v1", "v2", "v3"],
      [cleanCritique, cleanCritique, cleanCritique],
    );
    const variants = await generateVariants(
      { ...baseOptions, variants: 3 },
      three.deps,
    );
    expect(variants.map((variant) => variant.text).sort()).toEqual([
      "v1",
      "v2",
      "v3",
    ]);

    const one = chainDeps(["only"], [cleanCritique]);
    expect(
      await generateVariants({ ...baseOptions, variants: 1 }, one.deps),
    ).toHaveLength(1);
  });
});
