# GhostDesk

The back office for LinkedIn ghostwriters managing 3–15 clients: per-client
voice profiles, AI-assisted drafting, no-login client approval links, an
approved-posts queue, and white-label monthly reports.

**We never touch your LinkedIn account.** Publishing is manual by design.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- Postgres on Supabase (auth + DB + storage), Drizzle ORM
- Vercel AI SDK (provider-agnostic LLM calls), Resend (email), Vercel Cron

## Getting started

```bash
npm install
cp .env.example .env   # fill in your keys
npm run dev            # http://localhost:3000
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run build` | Production build (must pass before commit) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run test` | Vitest unit tests |

## Project docs

- `SPEC.md` — complete product specification (source of truth)
- `TASKS.md` — build checklist and milestones
- `CLAUDE.md` — working agreement and guardrails
