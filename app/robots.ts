import type { MetadataRoute } from "next";

const appUrl = process.env.APP_URL ?? "http://localhost:3000";

// D1.7: index the marketing surface; keep app, admin, APIs, and the
// tokenized/noindex routes out of crawlers.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/app",
        "/admin",
        "/api",
        "/staging",
        "/approve",
        "/report",
        "/demo-approval",
        "/login",
      ],
    },
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
