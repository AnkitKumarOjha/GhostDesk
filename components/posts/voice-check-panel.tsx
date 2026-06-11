import { Badge } from "@/components/ui/badge";
import type { Critique } from "@/lib/ai/critique";
import { highlightExcerpts } from "@/lib/voice-check";

const TYPE_LABELS: Record<Critique["violations"][number]["type"], string> = {
  ai_tell: "AI tell",
  banned_word: "Banned word",
  voice_mismatch: "Voice mismatch",
  structure: "Structure",
};

/**
 * Collapsed voice-check results (SPEC §4.7): violations with fixes, plus the
 * current text with flags marked inline where the excerpts still appear.
 */
export function VoiceCheckPanel({
  title,
  critique,
  currentText,
}: {
  title: string;
  critique: Critique;
  currentText: string | null;
}) {
  const segments = currentText
    ? highlightExcerpts(
        currentText,
        critique.violations.map((violation) => ({
          excerpt: violation.excerpt,
          why: violation.why,
        })),
      )
    : [];
  const hasInlineFlags = segments.some((segment) => segment.flagged);

  return (
    <details className="rounded-lg border">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-sm font-semibold">
        {title}
        <Badge
          variant={critique.voice_match_score >= 75 ? "secondary" : "outline"}
        >
          voice {critique.voice_match_score}/100
        </Badge>
        <Badge variant="outline">
          {critique.violations.length}{" "}
          {critique.violations.length === 1 ? "flag" : "flags"}
        </Badge>
      </summary>
      <div className="flex flex-col gap-4 border-t px-4 py-3">
        {critique.violations.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No violations — this reads like the client.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {critique.violations.map((violation, index) => (
              <li key={index} className="text-sm">
                <Badge variant="outline" className="mr-2">
                  {TYPE_LABELS[violation.type]}
                </Badge>
                <span className="font-medium">“{violation.excerpt}”</span>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {violation.why} — fix: {violation.fix}
                </p>
              </li>
            ))}
          </ul>
        )}
        {hasInlineFlags && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Flags in the current text
            </p>
            <p className="whitespace-pre-wrap rounded-md bg-muted/30 p-3 text-sm">
              {segments.map((segment, index) =>
                segment.flagged ? (
                  <mark
                    key={index}
                    title={segment.why}
                    className="rounded bg-amber-200 px-0.5 dark:bg-amber-800"
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={index}>{segment.text}</span>
                ),
              )}
            </p>
          </div>
        )}
        {critique.rewrite_instructions &&
          critique.rewrite_instructions !== "none" && (
            <p className="text-xs text-muted-foreground">
              Rewrite notes: {critique.rewrite_instructions}
            </p>
          )}
      </div>
    </details>
  );
}
