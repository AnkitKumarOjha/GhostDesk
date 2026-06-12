"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { readableTextOn } from "@/lib/contrast";

type View = "choose" | "approve" | "changes";

export function ApprovalForm({
  action,
  clientName,
  paragraphs,
  accentColor,
  demo = false,
}: {
  /** Server action for real submissions; omit in demo mode. */
  action?: (formData: FormData) => Promise<void>;
  clientName: string;
  paragraphs: string[];
  accentColor?: string | null;
  /** Live-demo mode (D1.6): no submission; confirming shows a local notice. */
  demo?: boolean;
}) {
  const [view, setView] = useState<View>("choose");
  const [openNotes, setOpenNotes] = useState<Set<number>>(new Set());
  const [demoDone, setDemoDone] = useState<null | View>(null);

  // Accent backgrounds get black/white text by luminance (contrast, a11y).
  const accentStyle = accentColor
    ? { backgroundColor: accentColor, color: readableTextOn(accentColor) }
    : undefined;

  function toggleNote(index: number) {
    setOpenNotes((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  if (demoDone) {
    return (
      <div className="rounded-md border bg-muted/40 p-4 text-center text-sm">
        <p className="font-medium">
          {demoDone === "approve"
            ? "That would approve the post."
            : "That would send your changes back."}
        </p>
        <p className="mt-1 text-muted-foreground">
          In the real thing, the ghostwriter is notified instantly. This demo
          doesn&apos;t save anything.
        </p>
        <button
          type="button"
          onClick={() => {
            setDemoDone(null);
            setView("choose");
          }}
          className="mt-3 text-xs font-medium underline"
        >
          Try the other option
        </button>
      </div>
    );
  }

  if (view === "choose") {
    return (
      <div className="flex flex-col gap-3">
        <Button
          type="button"
          size="lg"
          className="h-12 w-full text-base"
          style={accentStyle}
          onClick={() => setView("approve")}
        >
          Approve
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="h-12 w-full text-base"
          onClick={() => setView("changes")}
        >
          Request changes
        </Button>
      </div>
    );
  }

  return (
    <form
      action={demo ? undefined : action}
      onSubmit={
        demo
          ? (event) => {
              event.preventDefault();
              setDemoDone(view);
            }
          : undefined
      }
      className="flex flex-col gap-4"
    >
      <input
        type="hidden"
        name="decision"
        value={view === "approve" ? "approved" : "changes"}
      />

      {view === "changes" && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="comment">What should change?</Label>
            <Textarea
              id="comment"
              name="comment"
              rows={4}
              required
              autoFocus
              placeholder="Tell them what you'd like different…"
            />
          </div>

          {paragraphs.length > 1 && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">
                Optional: add a note to a specific part
              </p>
              <ul className="flex flex-col gap-2">
                {paragraphs.map((paragraph, index) => (
                  <li
                    key={index}
                    className="rounded-md border p-2 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleNote(index)}
                      className="w-full text-left"
                      aria-expanded={openNotes.has(index)}
                    >
                      <span className="block whitespace-pre-wrap text-muted-foreground">
                        {paragraph.length > 160
                          ? `${paragraph.slice(0, 160)}…`
                          : paragraph}
                      </span>
                      <span className="mt-1 block text-xs font-medium underline">
                        {openNotes.has(index) ? "Remove note" : "Add note"}
                      </span>
                    </button>
                    {openNotes.has(index) && (
                      <Textarea
                        name={`paragraph-note-${index}`}
                        rows={2}
                        className="mt-2"
                        placeholder="Note for this part…"
                        aria-label={`Note for part ${index + 1}`}
                        autoFocus
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="decidedName">Your name</Label>
        <Input
          id="decidedName"
          name="decidedName"
          required
          maxLength={120}
          defaultValue={clientName}
        />
        <p className="text-xs text-muted-foreground">
          Shown with your decision, e.g. “Approved by {clientName}”.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <SubmitButton
          size="lg"
          className="h-12 w-full text-base"
          style={view === "approve" ? accentStyle : undefined}
          pendingLabel={view === "approve" ? "Approving…" : "Sending…"}
        >
          {view === "approve" ? "Confirm approval" : "Send change request"}
        </SubmitButton>
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => setView("choose")}
        >
          Back
        </Button>
      </div>
    </form>
  );
}
