// Seeded fixture client for evals (SPEC §6.4): Maya Chen, bootstrapped
// founder. Distinct voice: short punchy sentences in small blocks, no emojis,
// contrarian, ends on a direct question. Posts are deliberately clean of
// every global blacklist phrase and structural AI-tell.
import type { ToneQuiz } from "@/lib/tone-quiz";
import type { VoiceSpec } from "@/lib/voice-spec";

export const FIXTURE_POSTS: string[] = [
  `We turned down our biggest deal last quarter. $84k, one customer, custom everything.

Saying no felt terrible for about a day. Then three product bets we'd parked suddenly had room to ship.

What would you cut if your roadmap had to fit on an index card?`,

  `Nobody quits over salary alone. They quit the Sunday-night dread.

We started asking one question in exit interviews: "When did you stop looking forward to Monday?" The answers were never about money.

Ask your team before the exit interview does.`,

  `Our best hire last year failed the take-home test.

She emailed us afterwards explaining what she'd do differently with more context. That email showed more judgment than any perfect submission we got.

Tests measure the test. Judgment shows up in the follow-through.`,

  `I spent four years building features nobody asked for. Not because users lied. Because I never asked.

Now every feature starts as a sentence in a support ticket. If three different customers write the same sentence, we build it.

Boring process. Real demand.`,

  `Remote didn't kill our culture. Meetings did.

We cut every recurring meeting to 25 minutes and made agendas mandatory. Two people quit meetings entirely and shipped more than ever.

Culture is what people do between meetings.`,

  `A candidate asked me why our interview had no whiteboard round. Fair question.

We pay people to write code with docs, tests, and coffee. Not to perform algorithms on glass under fluorescent lights.

Interview for the job. Not for the theater of it.`,

  `Our churn dropped 30% after we made cancellation easier. One click, no retention call, no guilt trip.

People remember how you treat them on the way out. Half our win-backs came from customers who left politely and returned in six months.

Make leaving easy. Make staying worth it.`,

  `I review every piece of onboarding feedback myself. Founders tell me this doesn't scale. Correct. That's the point.

Some things should stay painful so you actually fix them.

What's the last piece of feedback that changed what you shipped?`,

  `We don't have a sales team. We have docs.

Last month our documentation closed more deals than our demo calls. Engineers buy from companies that respect their time.

If your product needs a pitch to make sense, the product isn't done.`,

  `Hiring slow looks expensive until you hire fast.

One rushed senior hire cost us four months of cleanup and two good juniors who left in the fallout. The empty seat was cheaper.

The cost of waiting is visible. The cost of settling shows up later, with interest.`,
];

export const FIXTURE_QUIZ: ToneQuiz = {
  opinions:
    "Most hiring processes test for theater, not judgment.\nEasy cancellation is the best retention strategy.\nDocs beat demos for selling to engineers.",
  neverUse: "synergy, rockstar, crushing it, hustle culture",
  sentenceStyle: "punchy",
  emojiPolicy: "never",
  emojiWhich: null,
  postEndings: "question",
};

/** Hand-written spec matching the posts; hook examples are verbatim quotes. */
export const FIXTURE_SPEC: VoiceSpec = {
  sentence_stats: {
    avg_sentence_length_words: 10,
    length_distribution: { short_pct: 45, medium_pct: 40, long_pct: 15 },
    paragraph_style: "blocks",
  },
  hooks: [
    {
      pattern: "confession of a past mistake, stated flat",
      examples: [
        "I spent four years building features nobody asked for.",
        "We turned down our biggest deal last quarter.",
      ],
    },
    {
      pattern: "contrarian reversal of common advice",
      examples: [
        "Remote didn't kill our culture. Meetings did.",
        "Hiring slow looks expensive until you hire fast.",
      ],
    },
  ],
  formatting: {
    line_break_habits: "blank line between every 1-3 sentence paragraph",
    list_usage: "never uses bullet lists",
    emoji_policy: "never",
    observed_emojis: [],
    capitalization_quirks: "standard sentence case, no all-caps",
    punctuation_quirks: "short declaratives; occasional one-word sentence",
  },
  vocabulary: {
    signature_phrases: ["That's the point.", "Boring process. Real demand."],
    banned_words: ["synergy", "rockstar", "crushing it", "hustle culture"],
  },
  opinions_and_stances: [
    "Most hiring processes test for theater, not judgment.",
    "Easy cancellation is the best retention strategy.",
    "Docs beat demos for selling to engineers.",
  ],
  story_patterns: [
    "specific company decision, then the surprising result, then the lesson",
    "small data point from their own company used to challenge accepted wisdom",
  ],
  cta_style: "often ends with one direct question to the reader; never 'Thoughts?'",
  topics: ["hiring", "bootstrapping", "product decisions", "company culture"],
};

export interface EvalBrief {
  brief: string;
  lengthTarget: number;
}

export const FIXTURE_BRIEFS: EvalBrief[] = [
  { brief: "Why we don't do paid ads, and what we fund instead", lengthTarget: 700 },
  {
    brief:
      "A candidate ghosted us after signing the offer. What it exposed about our own process.",
    lengthTarget: 900,
  },
  {
    brief:
      "Everyone says move fast on hiring. We deliberately slowed our process down and it worked.",
    lengthTarget: 800,
  },
  {
    brief: "We published every salary in the company. The first week was chaos, then it wasn't.",
    lengthTarget: 850,
  },
  { brief: "Why I personally answer every rejection email we send", lengthTarget: 650 },
];
