"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";

// Slim "upgrade from Free" nudge. Dismissible per browser session
// (sessionStorage), so it reappears on a fresh session/login while still on
// Free. The app layout only mounts it for Free workspaces, so it vanishes the
// moment a plan is active. useSyncExternalStore reads the client-only flag
// without a hydration mismatch (server snapshot = not dismissed) and without
// set-state-in-effect.
const KEY = "gd_free_banner_dismissed_v1";
const EVENT = "gd:free-banner";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function FreePlanBanner() {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(KEY) === "1",
    () => false,
  );

  const dismiss = useCallback(() => {
    sessionStorage.setItem(KEY, "1");
    window.dispatchEvent(new Event(EVENT));
  }, []);

  if (dismissed) return null;

  return (
    <div className="border-b border-teal/20 bg-teal/5">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 text-sm">
        <p className="text-foreground">
          You&apos;re on the <span className="font-semibold">Free plan</span> — 1
          client. Upgrade for more.
        </p>
        <div className="flex items-center gap-1">
          <Link
            href="/app/settings"
            className="rounded-full bg-teal px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-teal-dark"
          >
            Upgrade
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="rounded p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
