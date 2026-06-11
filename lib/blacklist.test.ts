import { describe, expect, it } from "vitest";
import {
  DEFAULT_BLACKLIST_RULES,
  matchBlacklist,
  SEED_PHRASES,
  STRUCTURAL_RULES,
} from "./blacklist";

const hitRules = (text: string, options = {}) =>
  matchBlacklist(text, DEFAULT_BLACKLIST_RULES, options).map((hit) => hit.rule);

describe("seed list", () => {
  it("covers every SPEC §6.2 phrase and structural rule", () => {
    expect(SEED_PHRASES).toHaveLength(18);
    expect(STRUCTURAL_RULES.map((rule) => rule.key)).toEqual([
      "not_just_x_its_y",
      "parallel_triad",
      "emoji_bullet_spam",
      "hashtag_wall",
      "thoughts_ending",
      "em_dash_overuse",
      "one_line_per_sentence",
    ]);
    expect(DEFAULT_BLACKLIST_RULES).toHaveLength(25);
  });
});

describe("phrase matching", () => {
  it("matches case-insensitively with an excerpt", () => {
    const hits = matchBlacklist("We must Delve into the data.");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ rule: "delve", kind: "phrase" });
    expect(hits[0].excerpt).toContain("Delve into the data");
  });

  it("respects word boundaries", () => {
    expect(hitRules("The shelves were dusty.")).toEqual([]);
    expect(hitRules("A robustness check.")).toEqual([]);
  });

  it("catches simple suffix forms", () => {
    expect(hitRules("This unlocks growth.")).toContain("unlock");
    expect(hitRules("Sales skyrocketed.")).toContain("skyrocket");
  });

  it("treats hyphens/spaces and curly apostrophes as equivalent", () => {
    expect(hitRules("a real game changer")).toContain("game-changer");
    expect(hitRules("I’m humbled to announce")).toContain("i'm humbled");
    expect(hitRules("in today’s fast-paced world…")).toContain(
      "in today's fast-paced world",
    );
  });

  it("merges per-client banned phrases without duplicating global ones", () => {
    const hits = matchBlacklist(
      "Our synergy will delve deep.",
      DEFAULT_BLACKLIST_RULES,
      { clientBannedPhrases: ["synergy", "Delve"] },
    );
    const rules = hits.map((hit) => hit.rule);
    expect(rules).toContain("synergy");
    expect(rules.filter((rule) => rule.toLowerCase() === "delve")).toHaveLength(1);
  });
});

describe("structural rules", () => {
  it("flags “it's not just X, it's Y”", () => {
    expect(hitRules("It's not just a tool, it's a movement.")).toContain(
      "not_just_x_its_y",
    );
    expect(hitRules("It’s not just about speed, it’s about trust.")).toContain(
      "not_just_x_its_y",
    );
    expect(hitRules("It's not just me who thinks so.")).not.toContain(
      "not_just_x_its_y",
    );
  });

  it("flags perfectly parallel triads of short sentences", () => {
    expect(
      hitRules("Build the product. Build the team. Build the future."),
    ).toContain("parallel_triad");
    expect(
      hitRules("Build the product. Ship it fast. Learn from users."),
    ).not.toContain("parallel_triad");
  });

  it("flags three or more emoji-bullet lines", () => {
    expect(hitRules("🚀 Growth\n✅ Results\n💡 Ideas")).toContain(
      "emoji_bullet_spam",
    );
    expect(hitRules("🚀 Growth\nplain line\nanother plain line")).not.toContain(
      "emoji_bullet_spam",
    );
  });

  it("flags hashtag walls of more than 3", () => {
    expect(hitRules("great day #ai #growth #startup #hustle")).toContain(
      "hashtag_wall",
    );
    expect(hitRules("great day #ai #growth #startup")).not.toContain(
      "hashtag_wall",
    );
  });

  it("flags posts ending with Thoughts?", () => {
    expect(hitRules("Here is my hot take.\n\nThoughts?")).toContain(
      "thoughts_ending",
    );
    expect(hitRules("Thoughts? I have many.\nHere they are.")).not.toContain(
      "thoughts_ending",
    );
  });

  it("flags more than 2 em dashes", () => {
    expect(hitRules("a — b — c — d")).toContain("em_dash_overuse");
    expect(hitRules("a — b — c")).not.toContain("em_dash_overuse");
  });

  it("flags one-sentence-per-line formatting unless the client writes that way", () => {
    const staccato = [
      "I quit my job.",
      "Everyone said I was crazy.",
      "They were wrong.",
      "Six months later we hit 1M ARR.",
      "Here is what I learned.",
      "Trust yourself.",
    ].join("\n");
    expect(hitRules(staccato)).toContain("one_line_per_sentence");
    expect(
      hitRules(staccato, { clientWritesOneLinePerSentence: true }),
    ).not.toContain("one_line_per_sentence");

    const paragraphs =
      "I quit my job last year, and everyone said I was crazy. They were wrong about almost everything.\n\nSix months later we hit 1M ARR, which taught me a lot about conviction.";
    expect(hitRules(paragraphs)).not.toContain("one_line_per_sentence");
  });

  it("only runs structural rules present in the active rule set", () => {
    const phrasesOnly = DEFAULT_BLACKLIST_RULES.filter(
      (rule) => rule.kind === "phrase",
    );
    expect(
      matchBlacklist("a — b — c — d\n\nThoughts?", phrasesOnly),
    ).toEqual([]);
  });
});

describe("clean text", () => {
  it("returns no hits on a normal human post", () => {
    const post =
      "Last week a client asked me why their posts get comments but no leads.\n\nWe looked at the data together and found the answer in their CTAs: every post ended by asking for engagement, not conversation.\n\nWe changed one line. Two DMs came in the next day.";
    expect(matchBlacklist(post)).toEqual([]);
  });
});
