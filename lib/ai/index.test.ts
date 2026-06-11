import type {
  LanguageModelV3GenerateResult,
  LanguageModelV3Usage,
} from "@ai-sdk/provider";
import { MockEmbeddingModelV3, MockLanguageModelV3 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { getAiConfig } from "./config";
import { aiEmbed, aiGenerateObject, aiGenerateText, type AiDeps } from "./index";

const usage: LanguageModelV3Usage = {
  inputTokens: { total: 100, noCache: 80, cacheRead: 20, cacheWrite: undefined },
  outputTokens: { total: 50, text: 50, reasoning: undefined },
};

function textResult(text: string): LanguageModelV3GenerateResult {
  return {
    content: [{ type: "text", text }],
    finishReason: { unified: "stop", raw: undefined },
    usage,
    warnings: [],
  };
}

function makeDeps(opts: {
  env: Record<string, string>;
  models: Record<string, MockLanguageModelV3>;
  embedding?: MockEmbeddingModelV3;
}) {
  const log = vi.fn(async () => {});
  const deps: AiDeps = {
    resolveModel: (provider, modelId) => {
      const model = opts.models[`${provider}/${modelId}`];
      if (!model) throw new Error(`no mock for ${provider}/${modelId}`);
      return model;
    },
    resolveEmbedding: () => {
      if (!opts.embedding) throw new Error("no mock embedding model");
      return opts.embedding;
    },
    log: log as unknown as AiDeps["log"],
    env: opts.env,
  };
  return { deps, log };
}

describe("getAiConfig", () => {
  it("defaults to Gemini Flash for all passes with no fallback", () => {
    const config = getAiConfig({});
    expect(config.provider).toBe("gemini");
    expect(config.models).toEqual({
      draft: "gemini-2.5-flash",
      critique: "gemini-2.5-flash",
      extract: "gemini-2.5-flash",
    });
    expect(config.fallback).toBeNull();
    expect(config.embeddings).toEqual({
      provider: "gemini",
      model: "text-embedding-004",
    });
  });

  it("reads per-pass models and enables Groq fallback when a key exists", () => {
    const config = getAiConfig({
      AI_PROVIDER: "gemini",
      AI_MODEL_DRAFT: "model-a",
      AI_MODEL_CRITIQUE: "model-b",
      AI_MODEL_EXTRACT: "model-c",
      GROQ_API_KEY: "gk",
    });
    expect(config.models).toEqual({
      draft: "model-a",
      critique: "model-b",
      extract: "model-c",
    });
    expect(config.fallback).toEqual({
      provider: "groq",
      model: "llama-3.3-70b-versatile",
    });
  });

  it("does not fall back to Groq when Groq is already the primary", () => {
    const config = getAiConfig({
      AI_PROVIDER: "groq",
      GROQ_API_KEY: "gk",
    });
    expect(config.fallback).toBeNull();
  });

  it("rejects unknown providers", () => {
    expect(() =>
      getAiConfig({ AI_PROVIDER: "bard" }),
    ).toThrow(/AI_PROVIDER/);
  });
});

describe("aiGenerateText", () => {
  it("returns text + flattened usage and logs an ai_call event without prompt text", async () => {
    const { deps, log } = makeDeps({
      env: { AI_PROVIDER: "gemini", AI_MODEL_DRAFT: "flash" },
      models: {
        "gemini/flash": new MockLanguageModelV3({ doGenerate: textResult("hi") }),
      },
    });
    const result = await aiGenerateText(
      {
        pass: "draft",
        system: "VOICE SPEC SECRET PREFIX",
        prompt: "SECRET BRIEF",
        workspaceId: "ws-1",
        eventMeta: { variants: 1 },
      },
      deps,
    );
    expect(result.text).toBe("hi");
    expect(result.provider).toBe("gemini");
    expect(result.model).toBe("flash");
    expect(result.fellBack).toBe(false);
    expect(result.usage).toMatchObject({
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 20,
    });

    expect(log).toHaveBeenCalledTimes(1);
    const [name, eventOpts] = log.mock.calls[0] as unknown as [
      string,
      { workspaceId: string; meta: Record<string, unknown> },
    ];
    expect(name).toBe("ai_call");
    expect(eventOpts.workspaceId).toBe("ws-1");
    expect(eventOpts.meta).toMatchObject({
      pass: "draft",
      provider: "gemini",
      model: "flash",
      fell_back: false,
      input_tokens: 100,
      output_tokens: 50,
      variants: 1,
    });
    // Prompt content must never leak into event meta.
    expect(JSON.stringify(eventOpts.meta)).not.toContain("SECRET");
  });

  it("falls back to Groq when the primary provider fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, log } = makeDeps({
      env: {
        AI_PROVIDER: "gemini",
        AI_MODEL_DRAFT: "flash",
        GROQ_API_KEY: "gk",
      },
      models: {
        "gemini/flash": new MockLanguageModelV3({
          doGenerate: () => {
            throw new Error("quota exceeded");
          },
        }),
        "groq/llama-3.3-70b-versatile": new MockLanguageModelV3({
          doGenerate: textResult("from groq"),
        }),
      },
    });
    const result = await aiGenerateText({ pass: "draft", prompt: "p" }, deps);
    expect(result.text).toBe("from groq");
    expect(result.fellBack).toBe(true);
    expect(result.provider).toBe("groq");
    expect(result.model).toBe("llama-3.3-70b-versatile");
    const meta = (log.mock.calls[0] as unknown as [string, { meta: Record<string, unknown> }])[1]
      .meta;
    expect(meta.fell_back).toBe(true);
    vi.restoreAllMocks();
  });

  it("rethrows the primary error when no fallback is configured", async () => {
    const { deps } = makeDeps({
      env: { AI_PROVIDER: "gemini", AI_MODEL_DRAFT: "flash" },
      models: {
        "gemini/flash": new MockLanguageModelV3({
          doGenerate: () => {
            throw new Error("quota exceeded");
          },
        }),
      },
    });
    await expect(
      aiGenerateText({ pass: "draft", prompt: "p" }, deps),
    ).rejects.toThrow("quota exceeded");
  });

  it("marks the system prefix cacheable on Anthropic", async () => {
    const model = new MockLanguageModelV3({ doGenerate: textResult("ok") });
    const { deps } = makeDeps({
      env: { AI_PROVIDER: "anthropic", AI_MODEL_DRAFT: "claude-x" },
      models: { "anthropic/claude-x": model },
    });
    await aiGenerateText(
      { pass: "draft", system: "static prefix", prompt: "brief" },
      deps,
    );
    const systemMessage = model.doGenerateCalls[0].prompt.find(
      (m) => m.role === "system",
    );
    expect(systemMessage?.providerOptions).toMatchObject({
      anthropic: { cacheControl: { type: "ephemeral" } },
    });
  });

  it("sends the system prefix plainly on Gemini (implicit prefix caching)", async () => {
    const model = new MockLanguageModelV3({ doGenerate: textResult("ok") });
    const { deps } = makeDeps({
      env: { AI_PROVIDER: "gemini", AI_MODEL_DRAFT: "flash" },
      models: { "gemini/flash": model },
    });
    await aiGenerateText(
      { pass: "draft", system: "static prefix", prompt: "brief" },
      deps,
    );
    const [systemMessage] = model.doGenerateCalls[0].prompt;
    expect(systemMessage).toMatchObject({
      role: "system",
      content: "static prefix",
    });
  });
});

describe("aiGenerateObject", () => {
  it("parses schema-validated JSON and uses the pass-specific model", async () => {
    const { deps, log } = makeDeps({
      env: {
        AI_PROVIDER: "gemini",
        AI_MODEL_DRAFT: "flash",
        AI_MODEL_CRITIQUE: "critique-model",
      },
      models: {
        "gemini/critique-model": new MockLanguageModelV3({
          doGenerate: textResult('{"score": 88}'),
        }),
      },
    });
    const result = await aiGenerateObject(
      {
        pass: "critique",
        prompt: "judge this",
        schema: z.object({ score: z.number() }),
      },
      deps,
    );
    expect(result.object).toEqual({ score: 88 });
    expect(result.model).toBe("critique-model");
    expect(
      (log.mock.calls[0] as unknown as [string, { meta: Record<string, unknown> }])[1].meta.pass,
    ).toBe("critique");
  });
});

describe("aiEmbed", () => {
  it("returns the embedding and logs token usage", async () => {
    const { deps, log } = makeDeps({
      env: { EMBEDDINGS_PROVIDER: "gemini", EMBEDDINGS_MODEL: "emb-1" },
      models: {},
      embedding: new MockEmbeddingModelV3({
        doEmbed: async () => ({
          embeddings: [[0.1, 0.2, 0.3]],
          usage: { tokens: 7 },
          warnings: [],
        }),
      }),
    });
    const embedding = await aiEmbed("some post", { workspaceId: "ws-1" }, deps);
    expect(embedding).toEqual([0.1, 0.2, 0.3]);
    const [name, eventOpts] = log.mock.calls[0] as unknown as [
      string,
      { workspaceId: string; meta: Record<string, unknown> },
    ];
    expect(name).toBe("ai_call");
    expect(eventOpts.meta).toMatchObject({
      pass: "embed",
      provider: "gemini",
      model: "emb-1",
      input_tokens: 7,
    });
  });
});
