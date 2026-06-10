# CLAUDE.md — GhostDesk

## What this is
GhostDesk is the back office for LinkedIn ghostwriters managing 3–15 clients.
Core loop: voice profile per client → AI-assisted draft in that voice → no-login
client approval link → approved queue → manual publish → metrics → white-label report.
Positioning: "We never touch your LinkedIn account." Full details in SPEC.md.
Execution order and human gates in TASKS.md.

## Stack
- Next.js (App Router) + TypeScript, Tailwind CSS, shadcn/ui
- Postgres on Supabase (auth + DB + storage), Drizzle ORM
- Vercel AI SDK for all LLM calls (provider-agnostic; default Gemini Flash free tier, Groq fallback)
- Resend for transactional email, Vercel Cron for scheduled nudges
- Deploy: Vercel (app) + Supabase (data). Target: free tiers only.

## Commands
- `npm run dev` — local dev
- `npm run build` — must pass before any commit is considered done
- `npm run lint` / `npm run typecheck` — must be clean
- `npm run test` — Vitest; security-sensitive logic (tokens, plan gating) must have tests
- `npx drizzle-kit generate && npx drizzle-kit migrate` — schema changes

## Hard guardrails (never violate)
1. NEVER integrate LinkedIn login, posting APIs, cookies, or scraping. Publishing is
   manual (copy + reminder). This is a product decision, not a missing feature.
2. NEVER add: auto-publishing, analytics scraping, AI image/carousel generation,
   team seats, engagement/comment automation, third-party integrations, native
   mobile apps. These are explicit non-goals for v1 (see SPEC.md §Non-goals).
3. All LLM calls go through `lib/ai/` adapter. No provider SDK imported anywhere else.
   Model + provider come from env vars. No hardcoded model names outside the adapter.
4. The client approval page must work logged-out, on a cheap Android phone, on bad
   internet: server-rendered, minimal JS, no auth, no heavy libraries.
5. Approval tokens: 32+ bytes crypto-random, single-purpose, revocable, never enumerable.
   Rate-limit all public approval endpoints.
6. Secrets only in env vars. Provide .env.example. Never commit .env.

## Conventions
- Small modules; server actions or route handlers per feature folder under `app/`.
- Drizzle schema in `db/schema.ts` is the single source of truth; migrations checked in.
- Every user-facing mutation logs an event to the `events` table (see SPEC.md §Instrumentation).
- UI: clean, fast, desktop-first for the ghostwriter app; mobile-first ONLY for the
  client approval page and report view.
- Copy-to-clipboard must preserve LinkedIn line breaks (`\n`), no markdown.
- Prefer boring, well-known patterns over clever ones. Optimize for a solo maintainer.

## Working agreement — AUTONOMOUS MODE
- Execute TASKS.md strictly in order, starting at the first unchecked task. Do not
  wait for approval between tasks.
- Per task: implement → run build + lint + typecheck + tests → fix until green →
  check the box in TASKS.md → commit with a conventional message
  (e.g. `feat(approval): magic link page`). Never batch multiple tasks in one commit.
- STOP only at tasks marked HUMAN GATE. Summarize what was built and list exactly
  what the human must verify. Do not proceed past a gate on your own.
- If blocked after 2 honest attempts: write the problem + attempted fixes to
  BLOCKERS.md, skip to the next task that doesn't depend on it, and say so.
- If a decision isn't covered by SPEC.md, choose the simplest option and log it in
  DECISIONS.md rather than asking.
- Schema (db/schema.ts) is created ONCE, complete, from SPEC.md §7 — not grown
  table-by-table. Later tasks may only add migrations, never ad-hoc columns.
- Re-read the relevant SPEC.md section before starting each task; TASKS.md lines
  are pointers, SPEC.md is the source of truth.
