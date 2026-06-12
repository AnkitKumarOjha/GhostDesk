"use client";

import { useEffect } from "react";

function track(name: string, meta: Record<string, string> = {}) {
  const body = JSON.stringify({ name, meta });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {
    // fall through to fetch
  }
  void fetch("/api/track", {
    method: "POST",
    body,
    headers: { "content-type": "application/json" },
    keepalive: true,
  }).catch(() => {});
}

/**
 * Landing analytics (D1.8): landing_view on mount, section_view when pricing
 * scrolls in, cta_click on any [data-cta], and checkout_start when a plan CTA
 * is clicked. All anonymous, fire-and-forget.
 */
export function LandingAnalytics() {
  useEffect(() => {
    track("landing_view");

    const pricing = document.getElementById("pricing");
    let pricingObserver: IntersectionObserver | undefined;
    if (pricing) {
      pricingObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              track("section_view", { section: "pricing" });
              pricingObserver?.disconnect();
            }
          }
        },
        { threshold: 0.3 },
      );
      pricingObserver.observe(pricing);
    }

    const onClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest(
        "[data-cta]",
      );
      if (!target) return;
      const location = target.getAttribute("data-cta") ?? "unknown";
      track("cta_click", { location });
      if (location.startsWith("plan-")) {
        track("checkout_start", { plan: location.replace("plan-", "") });
      }
    };
    document.addEventListener("click", onClick);

    return () => {
      pricingObserver?.disconnect();
      document.removeEventListener("click", onClick);
    };
  }, []);

  return null;
}
