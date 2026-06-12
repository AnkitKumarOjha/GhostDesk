"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Toaster, toast } from "sonner";

// Success confirmations from server-action redirects (?saved=1, ?sent=…, etc).
// Errors stay as contextual inline messages near their forms by design.
function messageFor(key: string, value: string): string | null {
  switch (key) {
    case "saved":
      return value === "flywheel" ? "Tune-up applied" : "Saved";
    case "sent":
      return value === "emailed"
        ? "Approval link emailed to your client"
        : "Link created — copy it to share";
    case "generated":
      return value === "3"
        ? "Three variants generated"
        : "Draft generated in voice";
    case "chosen":
      return "Variant applied";
    case "checked":
      return "Voice check complete";
    case "metrics":
      return "Metrics saved";
    case "published":
      return "Marked as published — nice work";
    case "added":
      return `${value} ${value === "1" ? "post" : "posts"} added`;
    case "spec":
      return `Voice spec v${value} extracted`;
    case "dismissed":
      return "Proposals dismissed";
    default:
      return null;
  }
}

const SUCCESS_KEYS = [
  "saved",
  "sent",
  "generated",
  "chosen",
  "checked",
  "metrics",
  "published",
  "added",
  "spec",
  "dismissed",
];

function ToastFromParams() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const handled = useRef("");

  useEffect(() => {
    const key = SUCCESS_KEYS.find((k) => params.get(k) !== null);
    if (!key) return;
    const value = params.get(key) ?? "";
    const signature = `${pathname}?${key}=${value}`;
    if (handled.current === signature) return;
    handled.current = signature;

    const message = messageFor(key, value);
    if (message) toast.success(message);

    // Strip the handled param so a refresh/back doesn't re-toast (and the
    // page's inline success banner, reading the same param, clears too).
    const next = new URLSearchParams(params);
    next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [params, pathname, router]);

  return null;
}

export function AppToaster() {
  return (
    <>
      <Toaster richColors position="top-center" />
      <Suspense fallback={null}>
        <ToastFromParams />
      </Suspense>
    </>
  );
}
