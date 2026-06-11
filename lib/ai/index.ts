// lib/ai — the single gateway for all LLM calls (CLAUDE.md guardrail 3).
// Provider + per-pass models from env (SPEC §6.1), Groq fallback on primary
// failure, prompt caching for the static prefix where the provider supports
// it, and token usage logged to the events table per call.
import {
  embed,
  generateObject,
  generateText,
  type EmbeddingModel,
  type JSONValue,
  type LanguageModel,
  type LanguageModelUsage,
  type ModelMessage,
} from "ai";
import type { z } from "zod";
import { logEvent } from "@/lib/events";
import { getAiConfig, type AiPass, type AiProvider } from "./config";
import { resolveEmbeddingModel, resolveLanguageModel } from "./provider";

export type { AiPass, AiProvider } from "./config";
export { getAiConfig } from "./config";

export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cacheReadTokens?: number;
}

export interface AiCallInfo {
  provider: AiProvider;
  model: string;
  pass: AiPass;
  fellBack: boolean;
  usage: AiUsage;
  durationMs: number;
}

export interface AiTextResult extends AiCallInfo {
  text: string;
}

export interface AiObjectResult<T> extends AiCallInfo {
  object: T;
}

export interface AiCallOptions {
  pass: AiPass;
  /**
   * Static prefix — voice spec + exemplars + global rules. Keep it stable
   * across calls for the same client: Gemini and Groq cache stable prefixes
   * implicitly, and on Anthropic it is explicitly marked cacheable.
   */
  system?: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  /** Attributes the ai_call usage event to a workspace. */
  workspaceId?: string | null;
  /** Extra fields merged into the ai_call event meta. Never put prompt text here. */
  eventMeta?: Record<string, unknown>;
}

/** Injectable seams so tests can run without provider keys or a database. */
export interface AiDeps {
  resolveModel: (provider: AiProvider, modelId: string) => LanguageModel;
  resolveEmbedding: (provider: AiProvider, modelId: string) => EmbeddingModel;
  log: typeof logEvent;
  env: Record<string, string | undefined>;
}

const defaultDeps: AiDeps = {
  resolveModel: resolveLanguageModel,
  resolveEmbedding: resolveEmbeddingModel,
  log: logEvent,
  env: process.env,
};

function flattenUsage(usage: LanguageModelUsage | undefined): AiUsage {
  return {
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens: usage?.totalTokens,
    cacheReadTokens: usage?.inputTokenDetails?.cacheReadTokens,
  };
}

/**
 * Shapes the prompt so the static prefix can be cached: Anthropic needs an
 * explicit cache-control marker on the system message; Gemini and Groq cache
 * stable prefixes implicitly, so the plain system string suffices.
 */
function promptArgs(
  opts: AiCallOptions,
  provider: AiProvider,
): { system?: string; prompt: string } | { messages: ModelMessage[] } {
  if (!opts.system) return { prompt: opts.prompt };
  if (provider === "anthropic") {
    return {
      messages: [
        {
          role: "system",
          content: opts.system,
          providerOptions: {
            anthropic: { cacheControl: { type: "ephemeral" } },
          },
        },
        { role: "user", content: opts.prompt },
      ],
    };
  }
  return { system: opts.system, prompt: opts.prompt };
}

async function callWithFallback<R extends { usage: LanguageModelUsage }>(
  opts: AiCallOptions,
  deps: AiDeps,
  invoke: (model: LanguageModel, provider: AiProvider) => Promise<R>,
): Promise<{ raw: R; info: AiCallInfo }> {
  const config = getAiConfig(deps.env);
  const started = Date.now();
  let provider = config.provider;
  let model = config.models[opts.pass];
  let fellBack = false;
  let raw: R;
  try {
    raw = await invoke(deps.resolveModel(provider, model), provider);
  } catch (primaryError) {
    if (!config.fallback) throw primaryError;
    console.error(
      `ai: ${provider}/${model} failed on ${opts.pass} pass, falling back to ${config.fallback.provider}/${config.fallback.model}:`,
      primaryError,
    );
    ({ provider, model } = config.fallback);
    fellBack = true;
    raw = await invoke(deps.resolveModel(provider, model), provider);
  }
  const usage = flattenUsage(raw.usage);
  const info: AiCallInfo = {
    provider,
    model,
    pass: opts.pass,
    fellBack,
    usage,
    durationMs: Date.now() - started,
  };
  await deps.log("ai_call", {
    workspaceId: opts.workspaceId ?? null,
    meta: {
      pass: opts.pass,
      provider,
      model,
      fell_back: fellBack,
      input_tokens: usage.inputTokens ?? null,
      output_tokens: usage.outputTokens ?? null,
      total_tokens: usage.totalTokens ?? null,
      cache_read_tokens: usage.cacheReadTokens ?? null,
      duration_ms: info.durationMs,
      ...opts.eventMeta,
    },
  });
  return { raw, info };
}

/**
 * Drafting is style transfer, not deep reasoning: cap reasoning on the text
 * passes so the output budget isn't consumed by thoughts before any text is
 * emitted (observed: gpt-oss on Groq spent 2046 of 2048 tokens reasoning and
 * returned an empty post; Gemini 2.5 thinking does the same under tight caps).
 */
function textPassProviderOptions(
  provider: AiProvider,
): Record<string, Record<string, JSONValue>> | undefined {
  if (provider === "gemini") {
    return { google: { thinkingConfig: { thinkingBudget: 1024 } } };
  }
  if (provider === "groq") {
    return { groq: { reasoningEffort: "low" } };
  }
  return undefined;
}

export async function aiGenerateText(
  opts: AiCallOptions,
  deps: AiDeps = defaultDeps,
): Promise<AiTextResult> {
  const { raw, info } = await callWithFallback(opts, deps, (model, provider) =>
    generateText({
      model,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
      providerOptions: textPassProviderOptions(provider),
      ...promptArgs(opts, provider),
    }),
  );
  return { text: raw.text, ...info };
}

export async function aiGenerateObject<T>(
  opts: AiCallOptions & { schema: z.ZodType<T>; schemaName?: string },
  deps: AiDeps = defaultDeps,
): Promise<AiObjectResult<T>> {
  const { raw, info } = await callWithFallback(opts, deps, (model, provider) =>
    generateObject({
      model,
      schema: opts.schema,
      schemaName: opts.schemaName,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
      ...promptArgs(opts, provider),
    }),
  );
  return { object: raw.object as T, ...info };
}

export async function aiEmbed(
  value: string,
  opts: { workspaceId?: string | null } = {},
  deps: AiDeps = defaultDeps,
): Promise<number[]> {
  const config = getAiConfig(deps.env);
  const started = Date.now();
  const { embedding, usage } = await embed({
    model: deps.resolveEmbedding(
      config.embeddings.provider,
      config.embeddings.model,
    ),
    value,
  });
  await deps.log("ai_call", {
    workspaceId: opts.workspaceId ?? null,
    meta: {
      pass: "embed",
      provider: config.embeddings.provider,
      model: config.embeddings.model,
      input_tokens: usage?.tokens ?? null,
      duration_ms: Date.now() - started,
    },
  });
  return embedding;
}
