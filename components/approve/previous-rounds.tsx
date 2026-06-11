import { diffWords } from "@/lib/diff";
import { cn } from "@/lib/utils";

export type PreviousRound = {
  id: string;
  versionLabel: string;
  decidedAt: Date | null;
  decision: "approved" | "changes" | null;
  decidedName: string | null;
  comment: string | null;
  text: string;
  paragraphNotes: { paragraphIndex: number | null; body: string }[];
};

function DiffView({ before, after }: { before: string; after: string }) {
  const segments = diffWords(before, after);
  return (
    <p className="whitespace-pre-wrap text-sm leading-snug">
      {segments.map((seg, i) => {
        if (seg.type === "equal") return <span key={i}>{seg.text}</span>;
        if (seg.type === "add")
          return (
            <span
              key={i}
              className="rounded-sm bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
            >
              {seg.text}
            </span>
          );
        return (
          <span
            key={i}
            className="rounded-sm bg-rose-100 text-rose-900 line-through decoration-rose-400 dark:bg-rose-950 dark:text-rose-200"
          >
            {seg.text}
          </span>
        );
      })}
    </p>
  );
}

function formatDate(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Shown when a client re-reviews a post that was previously sent. Lists each
 * earlier round with the version they reviewed, their decision and comments,
 * and a highlighted diff of what changed into the current version.
 */
export function PreviousRounds({
  rounds,
  currentText,
}: {
  rounds: PreviousRound[];
  currentText: string;
}) {
  if (rounds.length === 0) return null;

  return (
    <details className="rounded-lg border bg-muted/30 p-3">
      <summary className="cursor-pointer text-sm font-medium">
        What changed since last time ({rounds.length} previous{" "}
        {rounds.length === 1 ? "round" : "rounds"})
      </summary>
      <ol className="mt-3 flex flex-col gap-4">
        {rounds.map((round, index) => {
          // Diff each round against the version that followed it: the next
          // older round in display order, or the current text for the latest.
          const nextText = index === 0 ? currentText : rounds[index - 1].text;
          return (
            <li
              key={round.id}
              className="flex flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {round.versionLabel}
                </span>
                {round.decision && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      round.decision === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800",
                    )}
                  >
                    {round.decision === "approved"
                      ? "Approved"
                      : "Changes requested"}
                    {round.decidedName ? ` · ${round.decidedName}` : ""}
                    {round.decidedAt ? ` · ${formatDate(round.decidedAt)}` : ""}
                  </span>
                )}
              </div>

              {round.comment && (
                <p className="rounded-md bg-background p-2 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">
                    Your note:{" "}
                  </span>
                  {round.comment}
                </p>
              )}

              {round.paragraphNotes.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {round.paragraphNotes.map((note, noteIndex) => (
                    <li
                      key={noteIndex}
                      className="border-l-2 pl-2 text-xs text-muted-foreground"
                    >
                      {note.paragraphIndex != null &&
                        `On part ${note.paragraphIndex + 1}: `}
                      {note.body}
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  {index === 0
                    ? "Changes from this version to the current one:"
                    : "Changes from this version to the next:"}
                </p>
                <DiffView before={round.text} after={nextText} />
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
