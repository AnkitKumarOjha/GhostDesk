import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { approvalLinks } from "@/db/schema";

export const DEFAULT_EXPIRY_DAYS = 14;

// 32 random bytes → 43 base64url chars, no padding.
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateApprovalToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Cheap format gate before any DB lookup: rejects junk and enumeration. */
export function isValidTokenFormat(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/**
 * Constant-time string comparison. Inputs are hashed first so length
 * differences neither throw nor leak timing.
 */
export function constantTimeEquals(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a).digest();
  const digestB = createHash("sha256").update(b).digest();
  return timingSafeEqual(digestA, digestB) && a.length === b.length;
}

export function tokenExpiryDate(
  from: Date,
  days: number = DEFAULT_EXPIRY_DAYS,
): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export function isTokenExpired(expiresAt: Date | null, now: Date): boolean {
  if (!expiresAt) return false;
  return expiresAt.getTime() <= now.getTime();
}

export type ApprovalLinkRow = typeof approvalLinks.$inferSelect;

export type LinkEvaluation =
  | { ok: true; link: ApprovalLinkRow }
  | { ok: false; reason: "not_found" | "revoked" | "decided" | "expired" };

/**
 * Pure decision: is this candidate link usable for the provided token right
 * now? All verification paths (page render, decision submit) go through here.
 */
export function evaluateLink(
  candidate: ApprovalLinkRow | null,
  providedToken: string,
  now: Date,
): LinkEvaluation {
  if (!isValidTokenFormat(providedToken)) {
    return { ok: false, reason: "not_found" };
  }
  if (!candidate || !constantTimeEquals(candidate.token, providedToken)) {
    return { ok: false, reason: "not_found" };
  }
  if (candidate.status === "revoked") {
    return { ok: false, reason: "revoked" };
  }
  if (candidate.status === "decided") {
    return { ok: false, reason: "decided" };
  }
  if (isTokenExpired(candidate.expiresAt, now)) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, link: candidate };
}

// --- DB glue (thin; logic lives in the pure functions above) ---

/**
 * Issues a fresh approval link for a post. Resending revokes every other
 * active link for the post first, so exactly one link is ever active.
 */
export async function issueApprovalLink(
  postId: string,
  opts: { now?: Date; expiryDays?: number; sentText?: string | null } = {},
): Promise<ApprovalLinkRow> {
  const now = opts.now ?? new Date();
  const db = getDb();

  await db
    .update(approvalLinks)
    .set({ status: "revoked" })
    .where(
      and(eq(approvalLinks.postId, postId), eq(approvalLinks.status, "active")),
    );

  const [link] = await db
    .insert(approvalLinks)
    .values({
      postId,
      token: generateApprovalToken(),
      status: "active",
      expiresAt: tokenExpiryDate(now, opts.expiryDays),
      sentText: opts.sentText ?? null,
    })
    .returning();

  return link;
}

/**
 * Resolves a raw token from a public URL to a usable link, or a refusal
 * reason. Never log the token.
 */
export async function verifyApprovalToken(
  rawToken: string,
  now: Date = new Date(),
): Promise<LinkEvaluation> {
  if (!isValidTokenFormat(rawToken)) {
    return { ok: false, reason: "not_found" };
  }
  const db = getDb();
  const candidate = await db.query.approvalLinks.findFirst({
    where: eq(approvalLinks.token, rawToken),
  });
  return evaluateLink(candidate ?? null, rawToken, now);
}

export async function markLinkDecided(linkId: string): Promise<void> {
  const db = getDb();
  await db
    .update(approvalLinks)
    .set({ status: "decided" })
    .where(eq(approvalLinks.id, linkId));
}
