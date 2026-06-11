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

## Deploying (Vercel + Supabase, free tiers)

1. **Supabase** — create a project at [supabase.com](https://supabase.com)
   (free tier).
   - Project Settings → API: copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
     `SUPABASE_SERVICE_ROLE_KEY`.
   - Project Settings → Database: copy the **pooled** connection string
     (port 6543) as `DATABASE_URL`.
   - Run migrations: `DATABASE_URL=... npx drizzle-kit migrate`.
   - Authentication → URL Configuration: set Site URL to your app URL and add
     `https://<your-app>/auth/confirm` to Redirect URLs.
   - Authentication → Email Templates → Magic Link: for server-side auth,
     change the link to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app`.
2. **Resend** — create an API key at [resend.com](https://resend.com) (free
   tier), verify your sending domain, set `RESEND_API_KEY`.
3. **AI** — get a free-tier Gemini API key (`GEMINI_API_KEY`); optionally a
   Groq key as fallback. Models are set via `AI_MODEL_*` env vars.
4. **Vercel** — import the repo at [vercel.com](https://vercel.com) (free
   Hobby tier).
   - Add every variable from `.env.example` in Project Settings → Environment
     Variables. Set `APP_URL` to the production URL and `CRON_SECRET` to a
     long random string.
   - `vercel.json` registers the cron jobs (hourly approval nudges, morning
     publish reminders). Cron schedules run in UTC.
5. Deploy. Sign in with your email, and the first login creates your
   workspace automatically.

## Project docs

- `SPEC.md` — complete product specification (source of truth)
- `TASKS.md` — build checklist and milestones
- `CLAUDE.md` — working agreement and guardrails
