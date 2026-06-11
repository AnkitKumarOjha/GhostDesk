"use client";

import { useRef, useState, useTransition } from "react";
import { LinkedInPreview } from "@/components/posts/linkedin-preview";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { countPostChars, LINKEDIN_CHAR_LIMIT } from "@/lib/post-text";
import { cn } from "@/lib/utils";

export function PostEditor({
  action,
  rewriteSelectionAction,
  initialText,
  initialScheduledFor,
  clientName,
  clientHeadline,
}: {
  action: (formData: FormData) => Promise<void>;
  /** Bound server action for "Rewrite selection in voice" (SPEC §4.7). */
  rewriteSelectionAction?: (
    selection: string,
  ) => Promise<{ text?: string; error?: string }>;
  initialText: string;
  initialScheduledFor: string;
  clientName: string;
  clientHeadline?: string | null;
}) {
  const [text, setText] = useState(initialText);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [rewriting, startRewriting] = useTransition();
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const charCount = countPostChars(text);
  const overLimit = charCount > LINKEDIN_CHAR_LIMIT;

  function handleRewriteSelection() {
    const textarea = textareaRef.current;
    if (!textarea || !rewriteSelectionAction) return;
    const { selectionStart, selectionEnd } = textarea;
    const selection = text.slice(selectionStart, selectionEnd);
    if (selection.trim().length < 5) {
      setRewriteError("Select a sentence or phrase in the text first.");
      return;
    }
    startRewriting(async () => {
      const result = await rewriteSelectionAction(selection);
      if (!result.text) {
        setRewriteError(result.error ?? "Rewrite failed.");
        return;
      }
      setRewriteError(null);
      setText(
        text.slice(0, selectionStart) + result.text + text.slice(selectionEnd),
      );
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="currentText">Post text</Label>
          <span
            className={cn(
              "text-xs tabular-nums",
              overLimit
                ? "font-semibold text-destructive"
                : "text-muted-foreground",
            )}
            role={overLimit ? "alert" : undefined}
          >
            {charCount.toLocaleString()} / {LINKEDIN_CHAR_LIMIT.toLocaleString()}
            {overLimit && " — over LinkedIn's limit"}
          </span>
        </div>
        <Textarea
          id="currentText"
          name="currentText"
          ref={textareaRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={14}
          placeholder={
            "Write the post here.\n\nLine breaks are preserved exactly as you type them."
          }
          className="whitespace-pre-wrap font-[inherit] leading-relaxed"
        />
        {rewriteSelectionAction && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={rewriting}
              onClick={handleRewriteSelection}
            >
              {rewriting && <Spinner />}
              {rewriting ? "Rewriting…" : "Rewrite selection in voice"}
            </Button>
            {rewriteError && (
              <span className="text-xs text-destructive" role="alert">
                {rewriteError}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="scheduledFor">Scheduled for</Label>
          <Input
            id="scheduledFor"
            name="scheduledFor"
            type="date"
            defaultValue={initialScheduledFor}
            className="w-44"
          />
        </div>
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </div>
      </form>

      <LinkedInPreview
        name={clientName}
        headline={clientHeadline}
        text={text || "Your post preview appears here as you type."}
      />
    </div>
  );
}
