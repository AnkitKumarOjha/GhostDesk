"use client";

import { useState } from "react";
import { LinkedInPreview } from "@/components/posts/linkedin-preview";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { countPostChars, LINKEDIN_CHAR_LIMIT } from "@/lib/post-text";
import { cn } from "@/lib/utils";

export function PostEditor({
  action,
  initialText,
  initialScheduledFor,
  clientName,
  clientHeadline,
}: {
  action: (formData: FormData) => Promise<void>;
  initialText: string;
  initialScheduledFor: string;
  clientName: string;
  clientHeadline?: string | null;
}) {
  const [text, setText] = useState(initialText);
  const charCount = countPostChars(text);
  const overLimit = charCount > LINKEDIN_CHAR_LIMIT;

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
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={14}
          placeholder={
            "Write the post here.\n\nLine breaks are preserved exactly as you type them."
          }
          className="whitespace-pre-wrap font-[inherit] leading-relaxed"
        />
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
