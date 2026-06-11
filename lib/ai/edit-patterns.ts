// One-line LLM pattern summary for an edit diff (SPEC §4.8), e.g.
// "shortened sentences, removed emojis, added question ending".
import { aiGenerateText, type AiDeps } from "@/lib/ai";
import { cleanDraftOutput } from "./draft";

export const EDIT_PATTERN_SYSTEM = `You analyze how a human editor changed an AI-ghostwritten LinkedIn draft. You see a word-level diff: deletions wrapped in [-...-], insertions wrapped in {+...+}, unchanged text plain.

Describe the EDITING PATTERN — what kind of changes the editor made, not the topic. Think: sentence length, tone, formality, emoji/punctuation habits, openings, endings, structure.

Output ONE line, at most 100 characters, lowercase, comma-separated phrases. Example: "shortened sentences, removed emojis, added question ending". Output the line only.`;

export async function summarizeEditPattern(
  opts: {
    rawDiff: string;
    workspaceId?: string | null;
    clientId?: string;
  },
  deps?: AiDeps,
): Promise<string> {
  const result = await aiGenerateText(
    {
      pass: "critique",
      system: EDIT_PATTERN_SYSTEM,
      prompt: opts.rawDiff.slice(0, 12000),
      temperature: 0.2,
      maxOutputTokens: 2048,
      workspaceId: opts.workspaceId,
      eventMeta: { client_id: opts.clientId, step: "edit_pattern_summary" },
    },
    deps,
  );
  const line = cleanDraftOutput(result.text).split("\n")[0].trim();
  return line.slice(0, 200);
}
