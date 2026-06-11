// AI adapter configuration — SPEC §6.1. Provider and per-pass models come
// from env vars only; no model names are hardcoded outside lib/ai.

export const AI_PROVIDERS = ["gemini", "groq", "anthropic", "openai"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

/** The three LLM passes of the generation pipeline (SPEC §6.2). */
export type AiPass = "draft" | "critique" | "extract";

export interface AiConfig {
  provider: AiProvider;
  models: Record<AiPass, string>;
  /**
   * Groq open-model fallback (SPEC §6.1), used when the primary provider
   * fails. Only configured when the primary isn't already Groq and a Groq
   * key is present.
   */
  fallback: { provider: "groq"; model: string } | null;
  embeddings: { provider: AiProvider; model: string };
}

const DEFAULT_MODEL = "gemini-2.5-flash";
// Groq-hosted open model that supports json_schema structured outputs — the
// critique/extract passes need it (llama-3.3 on Groq rejects json_schema).
const DEFAULT_FALLBACK_MODEL = "openai/gpt-oss-120b";
const DEFAULT_EMBEDDINGS_MODEL = "text-embedding-004";

function parseProvider(raw: string | undefined, envName: string): AiProvider {
  const provider = (raw || "gemini") as AiProvider;
  if (!AI_PROVIDERS.includes(provider)) {
    throw new Error(
      `${envName} must be one of ${AI_PROVIDERS.join("|")}, got "${raw}"`,
    );
  }
  return provider;
}

export function getAiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const provider = parseProvider(env.AI_PROVIDER, "AI_PROVIDER");
  return {
    provider,
    models: {
      draft: env.AI_MODEL_DRAFT || DEFAULT_MODEL,
      critique: env.AI_MODEL_CRITIQUE || DEFAULT_MODEL,
      extract: env.AI_MODEL_EXTRACT || DEFAULT_MODEL,
    },
    fallback:
      provider !== "groq" && env.GROQ_API_KEY
        ? {
            provider: "groq",
            model: env.AI_MODEL_FALLBACK || DEFAULT_FALLBACK_MODEL,
          }
        : null,
    embeddings: {
      provider: parseProvider(env.EMBEDDINGS_PROVIDER, "EMBEDDINGS_PROVIDER"),
      model: env.EMBEDDINGS_MODEL || DEFAULT_EMBEDDINGS_MODEL,
    },
  };
}
