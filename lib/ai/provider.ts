// The ONLY module that imports provider SDKs (CLAUDE.md guardrail 3).
// Everything else goes through lib/ai's public API.
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import type { EmbeddingModel, LanguageModel } from "ai";
import type { AiProvider } from "./config";

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function resolveLanguageModel(
  provider: AiProvider,
  modelId: string,
  env: Record<string, string | undefined> = process.env,
): LanguageModel {
  switch (provider) {
    case "gemini":
      return createGoogleGenerativeAI({
        apiKey: required(env.GEMINI_API_KEY, "GEMINI_API_KEY"),
      })(modelId);
    case "groq":
      return createGroq({
        apiKey: required(env.GROQ_API_KEY, "GROQ_API_KEY"),
      })(modelId);
    // Anthropic/OpenAI read their SDK-standard env keys
    // (ANTHROPIC_API_KEY / OPENAI_API_KEY).
    case "anthropic":
      return createAnthropic()(modelId);
    case "openai":
      return createOpenAI()(modelId);
  }
}

export function resolveEmbeddingModel(
  provider: AiProvider,
  modelId: string,
  env: Record<string, string | undefined> = process.env,
): EmbeddingModel {
  switch (provider) {
    case "gemini":
      return createGoogleGenerativeAI({
        apiKey: required(env.GEMINI_API_KEY, "GEMINI_API_KEY"),
      }).textEmbedding(modelId);
    case "openai":
      return createOpenAI().textEmbedding(modelId);
    default:
      throw new Error(
        `EMBEDDINGS_PROVIDER "${provider}" has no embeddings API; use gemini or openai`,
      );
  }
}
