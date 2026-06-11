import type { LanguageModelV3GenerateResult } from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { specFixture } from "@/lib/voice-spec.test";
import {
  buildDraftPrompt,
  buildDraftSystem,
  cleanDraftOutput,
  draftPost,
  renderVoiceSpecCompact,
} from "./draft";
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

function mockDeps(model: MockLanguageModelV3): AiDeps {
  return {
    resolveModel: () => model,
    resolveEmbedding: () => {
      throw new Error("unused");
    },
    log: vi.fn(async () => {}) as unknown as AiDeps["log"],
    env: { AI_PROVIDER: "gemini", AI_MODEL_DRAFT: "draft-model" },
  };
}

describe("renderVoiceSpecCompact", () => {
  it("includes every spec section", () => {
    const rendered = renderVoiceSpecCompact(specFixture());
    expect(rendered).toContain("avg 11 words");
    expect(rendered).toContain("40% short / 40% medium / 20% long");
    expect(rendered).toContain(
      `- contrarian opener: "Everyone tells you to post daily. They're wrong."`,
    );
    expect(rendered).toContain("NEVER use: synergy");
    expect(rendered).toContain("Signature phrases (use naturally): here's the thing");
    expect(rendered).toContain("How posts end: ends with a direct question");
    expect(rendered).toContain("Topics: sales; founder life");
  });
});

describe("buildDraftSystem", () => {
  it("is deterministic for the same spec + exemplars (cacheable prefix)", () => {
    const spec = specFixture();
    const exemplars = ["post one", "post two"];
    expect(buildDraftSystem(spec, exemplars)).toBe(
      buildDraftSystem(spec, exemplars),
    );
  });

  it("numbers exemplars and includes the global rules", () => {
    const system = buildDraftSystem(specFixture(), ["alpha", "beta"]);
    expect(system).toContain("EXAMPLE 1:\nalpha");
    expect(system).toContain("EXAMPLE 2:\nbeta");
    expect(system).toContain("Write AS the client, in first person");
    expect(system).toContain("At most 3000 characters");
    expect(system).toContain("Output the post text only");
  });
});

describe("buildDraftPrompt", () => {
  it("includes brief, optional angle, and length target", () => {
    expect(
      buildDraftPrompt({ brief: "launch story", angle: "vulnerable", lengthTarget: 900 }),
    ).toBe(
      "Brief: launch story\nAngle: vulnerable\nLength target: about 900 characters. Hard bounds: write no fewer than 810 and no more than 990 characters.",
    );
    expect(buildDraftPrompt({ brief: "launch story" })).toContain(
      "Length: typical for this client's posts.",
    );
  });
});

describe("cleanDraftOutput", () => {
  it("strips code fences and wrapping quotes", () => {
    expect(cleanDraftOutput('```\nMy post.\n```')).toBe("My post.");
    expect(cleanDraftOutput('"My post."')).toBe("My post.");
    expect(cleanDraftOutput("  My post.  ")).toBe("My post.");
  });

  it("keeps interior quotes and line breaks", () => {
    expect(cleanDraftOutput('He said "no".\n\nI disagreed.')).toBe(
      'He said "no".\n\nI disagreed.',
    );
  });
});

describe("draftPost", () => {
  it("drafts with the draft model and reports char count", async () => {
    const model = new MockLanguageModelV3({
      doGenerate: textResult("First line.\n\nSecond line."),
    });
    const result = await draftPost(
      {
        spec: specFixture(),
        exemplars: ["one"],
        brief: "why we raised prices",
        workspaceId: "ws-1",
        clientId: "c-1",
      },
      mockDeps(model),
    );
    expect(result.text).toBe("First line.\n\nSecond line.");
    expect(result.charCount).toBe(result.text.length);
    expect(result.overLimit).toBe(false);
    expect(model.doGenerateCalls).toHaveLength(1);
    const prompt = model.doGenerateCalls[0].prompt;
    expect(prompt[0].role).toBe("system");
    expect(prompt[prompt.length - 1].role).toBe("user");
  });

  it("flags drafts over the LinkedIn limit", async () => {
    const model = new MockLanguageModelV3({
      doGenerate: textResult("x".repeat(3100)),
    });
    const result = await draftPost(
      { spec: specFixture(), exemplars: [], brief: "b" },
      mockDeps(model),
    );
    expect(result.overLimit).toBe(true);
  });
});
