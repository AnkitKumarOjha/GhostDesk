// Public landing analytics sink (D1.8). Anonymous, no workspace. Hardened:
// strict event allowlist, tiny validated meta, per-IP rate limit. Never the
// place for sensitive data.
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logEvent, type EventName } from "@/lib/events";
import { rateLimit } from "@/lib/rate-limit";

const ALLOWED: ReadonlySet<EventName> = new Set([
  "landing_view",
  "section_view",
  "cta_click",
  "checkout_start",
]);

const bodySchema = z.object({
  name: z.string().max(40),
  meta: z
    .record(z.string().max(40), z.string().max(120))
    .optional()
    .default({}),
});

export async function POST(request: Request) {
  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const ipKey = createHash("sha256").update(ip).digest("hex").slice(0, 16);

  const limit = rateLimit(`track:${ipKey}`, { limit: 60, windowMs: 60_000 });
  if (!limit.allowed) {
    return new NextResponse(null, { status: 429 });
  }

  let parsed;
  try {
    parsed = bodySchema.safeParse(await request.json());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!parsed.success || !ALLOWED.has(parsed.data.name as EventName)) {
    return new NextResponse(null, { status: 400 });
  }

  await logEvent(parsed.data.name as EventName, {
    workspaceId: null,
    meta: parsed.data.meta,
  });
  return new NextResponse(null, { status: 204 });
}
