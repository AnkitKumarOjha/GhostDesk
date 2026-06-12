"use client";

import { useEffect } from "react";

/**
 * Tasteful scroll-in motion (DESIGN BRIEF: fade/translate, nothing autoplaying).
 * Adds `reveal-ready` to <html> only once JS runs, so without JS — or with
 * prefers-reduced-motion — every [data-reveal] element stays fully visible.
 */
export function RevealObserver() {
  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduce) return;

    const root = document.documentElement;
    root.classList.add("reveal-ready");

    const elements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 },
    );
    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      root.classList.remove("reveal-ready");
    };
  }, []);

  return null;
}
