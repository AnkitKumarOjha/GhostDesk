"use client";

import { useState } from "react";
import { MessageCircle, Repeat2, Send, ThumbsUp } from "lucide-react";
import { truncateForMobilePreview } from "@/lib/post-text";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * LinkedIn-style preview card with a mobile/full toggle. The mobile preview
 * truncation approximates LinkedIn's "...see more" and is labeled as such.
 * Line breaks render exactly as typed. (SPEC §4.10)
 */
export function LinkedInPreview({
  name,
  headline,
  text,
  className,
}: {
  name: string;
  headline?: string | null;
  text: string;
  className?: string;
}) {
  const [mode, setMode] = useState<"mobile" | "full">("mobile");
  const mobile = truncateForMobilePreview(text);
  const showTruncated = mode === "mobile" && mobile.isTruncated;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex rounded-md border text-sm"
          role="group"
          aria-label="Preview mode"
        >
          <button
            type="button"
            onClick={() => setMode("mobile")}
            aria-pressed={mode === "mobile"}
            className={cn(
              "rounded-l-md px-3 py-1",
              mode === "mobile" && "bg-muted font-medium",
            )}
          >
            Mobile
          </button>
          <button
            type="button"
            onClick={() => setMode("full")}
            aria-pressed={mode === "full"}
            className={cn(
              "rounded-r-md px-3 py-1",
              mode === "full" && "bg-muted font-medium",
            )}
          >
            Full text
          </button>
        </div>
        <span className="text-xs text-muted-foreground">
          Preview is approximate
        </span>
      </div>

      <div
        className={cn(
          "rounded-lg border bg-card p-4 text-card-foreground shadow-xs",
          mode === "mobile" && "max-w-sm",
        )}
      >
        <div className="flex items-start gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
            {initials(name) || "?"}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{name}</p>
            {headline && (
              <p className="truncate text-xs text-muted-foreground">
                {headline}
              </p>
            )}
            <p className="text-xs text-muted-foreground">1d · 🌐</p>
          </div>
        </div>

        <p className="mt-3 whitespace-pre-wrap text-sm leading-snug">
          {showTruncated ? mobile.text : text}
          {showTruncated && (
            <span className="text-muted-foreground"> …see more</span>
          )}
        </p>

        <div className="mt-3 flex justify-between border-t pt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <ThumbsUp className="size-3.5" /> Like
          </span>
          <span className="flex items-center gap-1">
            <MessageCircle className="size-3.5" /> Comment
          </span>
          <span className="flex items-center gap-1">
            <Repeat2 className="size-3.5" /> Repost
          </span>
          <span className="flex items-center gap-1">
            <Send className="size-3.5" /> Send
          </span>
        </div>
      </div>
    </div>
  );
}
