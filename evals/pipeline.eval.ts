// Pipeline evals (SPEC §6.4) — run with `npm run eval` BEFORE changing any
// prompt. Calls the real provider: needs GEMINI_API_KEY (or AI_PROVIDER=groq
// with GROQ_API_KEY) in .env/.env.local. Costs a few thousand tokens.
import { beforeAll, describe, expect, it } from "vitest";
import type { AiDeps } from "@/lib/ai";
import { critiqueSchema } from "@/lib/ai/critique";
import { extractVoiceSpec } from "@/lib/ai/extract";
import { generateVariant } from "@/lib/ai/generate";
import {
  resolveEmbeddingModel,
  resolveLanguageModel,
} from "@/lib/ai/provider";
import { DEFAULT_BLACKLIST_RULES, matchBlacklist } from "@/lib/blacklist";
import { voiceSpecSchema } from "@/lib/voice-spec";
import { loadEnv } from "@/lib/load-env";
import {
  FIXTURE_BRIEFS,
  FIXTURE_POSTS,
  FIXTURE_QUIZ,
  FIXTURE_SPEC,
} from "./fixtures";

// Real models, no database: events are skipped, env comes from .env files.
const evalDeps: AiDeps = {
  resolveModel: resolveLanguageModel,
  resolveEmbedding: resolveEmbeddingModel,
  log: async () => {},
  env: process.env,
};

const normalize = (text: string) =>
  text.replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

beforeAll(() => {
  loadEnv();
  const provider = process.env.AI_PROVIDER || "gemini";
  const key =
    provider === "groq"
      ? process.env.GROQ_API_KEY
      : provider === "gemini"
        ? process.env.GEMINI_API_KEY
        : process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error(
      `npm run eval calls the real ${provider} API — set the matching key in .env.local (SPEC §6.4).`,
    );
  }
});

describe("EXTRACTOR eval", () => {
  it("produces a schema-valid spec whose quotes are verbatim from the posts", async () => {
    const spec = await extractVoiceSpec(
      { postTexts: FIXTURE_POSTS, quiz: FIXTURE_QUIZ },
      evalDeps,
    );

    expect(voiceSpecSchema.safeParse(spec).success).toBe(true);
    expect(spec.hooks.length).toBeGreaterThan(0);

    const haystack = FIXTURE_POSTS.map(normalize);
    for (const hook of spec.hooks) {
      for (const example of hook.examples) {
        expect(
          haystack.some((post) => post.includes(normalize(example))),
          `hook example not verbatim: "${example}"`,
        ).toBe(true);
      }
    }

    // Quiz "never use" answers must end up in the banned list.
    const banned = spec.vocabulary.banned_words.map((word) => word.toLowerCase());
    expect(banned).toContain("synergy");
    expect(banned).toContain("rockstar");
  });
});

describe("generation pipeline eval (5 briefs)", () => {
  it.each(FIXTURE_BRIEFS)(
    "brief: $brief",
    async ({ brief, lengthTarget }) => {
      const variant = await generateVariant(
        {
          spec: FIXTURE_SPEC,
          exemplars: FIXTURE_POSTS.slice(0, 3),
          blacklistRules: DEFAULT_BLACKLIST_RULES,
          brief,
          lengthTarget,
        },
        evalDeps,
      );

      // Critique JSON validity (already schema-parsed in flight; re-assert).
      expect(critiqueSchema.safeParse(variant.critique).success).toBe(true);

      // Zero blacklist hits in the final text — global + client banned list.
      const hits = matchBlacklist(variant.text, DEFAULT_BLACKLIST_RULES, {
        clientBannedPhrases: FIXTURE_SPEC.vocabulary.banned_words,
      });
      expect(
        hits,
        `blacklist hits in final: ${hits.map((hit) => hit.rule).join(", ")}\n---\n${variant.text}`,
      ).toEqual([]);

      // Length within target ±20%.
      expect(variant.charCount).toBeGreaterThanOrEqual(lengthTarget * 0.8);
      expect(variant.charCount).toBeLessThanOrEqual(lengthTarget * 1.2);
    },
  );
});
