import { describe, expect, it } from "vitest";
import { specFixture } from "@/lib/voice-spec.test";
import {
  applyProposals,
  buildTuneUpPrompt,
  tuneUpProposalSchema,
  type TuneUpProposal,
} from "./tune-up";

describe("tuneUpProposalSchema", () => {
  it("accepts proposals only for tunable fields", () => {
    const good = {
      proposals: [
        {
          field: "cta_style",
          current_value: "ends with a question",
          proposed_value: "ends with a flat statement",
          reason: "editor removed the question in 4 of 5 drafts",
        },
      ],
    };
    expect(tuneUpProposalSchema.safeParse(good).success).toBe(true);

    const bad = {
      proposals: [
        {
          field: "sentence_stats.avg_sentence_length_words",
          current_value: "11",
          proposed_value: "8",
          reason: "shorter",
        },
      ],
    };
    expect(tuneUpProposalSchema.safeParse(bad).success).toBe(false);
  });
});

describe("applyProposals", () => {
  it("replaces string fields and splits array fields on lines", () => {
    const accepted: TuneUpProposal[] = [
      {
        field: "cta_style",
        current_value: "ends with a direct question",
        proposed_value: "ends with a flat statement",
        reason: "r",
      },
      {
        field: "vocabulary.banned_words",
        current_value: "synergy",
        proposed_value: "synergy\nrockstar\ngame on",
        reason: "r",
      },
    ];
    const next = applyProposals(specFixture(), accepted);
    expect(next.cta_style).toBe("ends with a flat statement");
    expect(next.vocabulary.banned_words).toEqual([
      "synergy",
      "rockstar",
      "game on",
    ]);
  });

  it("does not mutate the original spec and ignores empty acceptance", () => {
    const spec = specFixture();
    const before = structuredClone(spec);
    const next = applyProposals(spec, [
      {
        field: "topics",
        current_value: "sales; founder life",
        proposed_value: "pricing\nhiring",
        reason: "r",
      },
    ]);
    expect(spec).toEqual(before);
    expect(next.topics).toEqual(["pricing", "hiring"]);
    expect(applyProposals(spec, [])).toEqual(spec);
  });
});

describe("buildTuneUpPrompt", () => {
  it("includes spec, patterns, comments, and diff samples", () => {
    const prompt = buildTuneUpPrompt({
      spec: specFixture(),
      patternSummaries: ["shortened sentences"],
      clientComments: ["less salesy please"],
      rawDiffSamples: ["[-thrilled-]{+glad+}"],
    });
    expect(prompt).toContain("VOICE SPEC");
    expect(prompt).toContain("- shortened sentences");
    expect(prompt).toContain("- less salesy please");
    expect(prompt).toContain("[-thrilled-]{+glad+}");
  });

  it("marks missing evidence explicitly", () => {
    const prompt = buildTuneUpPrompt({
      spec: specFixture(),
      patternSummaries: [],
      clientComments: [],
      rawDiffSamples: [],
    });
    expect(prompt).toContain("none recorded");
    expect(prompt).toContain("CLIENT REVIEW COMMENTS:\nnone");
  });
});
