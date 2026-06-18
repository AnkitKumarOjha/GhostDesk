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
| `npm run eval` | Real-API pipeline evals (run before changing prompts) |
| `npm run seed` | Seed a demo workspace (`-- you@email.com` targets yours) |
| `npm run smoke -- <url>` | Production smoke test against a deploy |

## Deploying (Vercel + Supabase, free tiers)

1. **Supabase** — create a project at [supabase.com](https://supabase.com)
   (free tier).
   - Project Settings → API: copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
     `SUPABASE_SERVICE_ROLE_KEY`.
   - Project Settings → Database: copy the **pooled** connection string
     (port 6543) as `DATABASE_URL`.
   - Run migrations: `DATABASE_URL=... npx drizzle-kit migrate`.
   - **Authentication → URL Configuration** (do this exactly — a missing
     Redirect URL is why OAuth bounces back to the landing page with a stranded
     `?code=`). For the production deploy at `ghostdesk.rightcoder.net`:
     - **Site URL**: `https://ghostdesk.rightcoder.net`
     - **Redirect URLs** (add all four):
       - `https://ghostdesk.rightcoder.net/auth/callback`  ← Google OAuth lands here
       - `https://ghostdesk.rightcoder.net/auth/confirm`  ← magic-link / email-confirm / password-reset links
       - `http://localhost:3000/auth/callback`  ← local dev
       - `http://localhost:3000/auth/confirm`  ← local dev

     If a `redirectTo` isn't on this allowlist, Supabase silently falls back to
     the Site URL — which is exactly the bug where the code never gets
     exchanged. Both routes run the same handler (exchange code → bootstrap
     workspace → redirect to `/app`).
   - Authentication → Email Templates → Magic Link: for server-side auth,
     change the link to
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app`.
   - **Sign-in methods** — three converge on the same workspace (linked by
     verified email, so no duplicates):
     - *Magic link* and *email + password* work out of the box. Email
       confirmation and password-reset emails are sent through Resend with the
       app's branded layout (via the service-role `generateLink`), so keep
       `SUPABASE_SERVICE_ROLE_KEY` set.
     - *Google* — Authentication → Providers → Google → enable, and paste your
       `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. **Two different callback
       URLs are involved — this is the easy thing to get backwards:**
       - In **Google Cloud Console** (APIs & Services → Credentials → OAuth
         client → *Authorized redirect URIs*), use **Supabase's** callback, not
         our app: `https://<project-ref>.supabase.co/auth/v1/callback`. Google
         redirects to Supabase here.
       - In **Supabase** (the Redirect URLs above), our app's
         `…/auth/callback` is what Supabase redirects to afterward. Do **not**
         put our `/auth/callback` in Google, and do **not** put Supabase's
         `/auth/v1/callback` in Supabase's Redirect URLs.
2. **Resend** — create an API key at [resend.com](https://resend.com) (free
   tier), verify your sending domain, set `RESEND_API_KEY`.
3. **AI** — get a free-tier Gemini API key (`GEMINI_API_KEY`); optionally a
   Groq key as fallback. Models are set via `AI_MODEL_*` env vars.
4. **Vercel** — import the repo at [vercel.com](https://vercel.com) (free
   Hobby tier).
   - Add every variable from `.env.example` in Project Settings → Environment
     Variables. Set `APP_URL` to the production URL and `CRON_SECRET` to a
     long random string.
   - `vercel.json` registers **one daily cron** at `0 9 * * *` (09:00 UTC)
     hitting `/api/cron/run`, which runs every scheduled job (approval nudges +
     the morning publish reminder) in sequence. One daily entry keeps the free
     Hobby plan happy (Hobby only allows daily crons). Cron schedules run in UTC.
5. Deploy. Sign in with your email, and the first login creates your
   workspace automatically.
6. **Smoke test** — `npm run smoke -- https://<your-app>` verifies routing,
   auth gating, token 404s, and cron protection against the live deploy.

### Scheduled jobs (crons)

All scheduled work runs through one idempotent dispatcher, `/api/cron/run`
(`lib/cron.ts` → `runScheduledJobs()`). Each job is driven by elapsed-time
checks against DB timestamps, not by an assumption about how often it runs, so
it's safe at any cadence — once a day, hourly, or twice in a row never
double-sends or skips. Nudges, for example, fire the 24h reminder once the
link has been waiting ≥24h with no 24h nudge yet, and the 48h reminder likewise
(max 2, respecting per-client/per-link toggles), catching up correctly even if
the only run that day is at 09:00 UTC.

The route is protected by `CRON_SECRET` (sent as `Authorization: Bearer
<CRON_SECRET>`). Vercel Cron adds that header automatically.

**Finer precision later (free), no code change** — point an external scheduler
at the same route hourly:

- **cron-job.org**: new cron job → URL `https://<your-app>/api/cron/run`,
  schedule every hour, add a request header `Authorization: Bearer <CRON_SECRET>`.
- **GitHub Actions**: a workflow on `schedule: - cron: "0 * * * *"` running
  `curl -fsS -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" https://<your-app>/api/cron/run`.

You can keep the Vercel daily cron and add the external hourly trigger on top —
both call the same idempotent dispatcher, so overlap is harmless.

**Switching back to native Vercel hourly crons (Pro)** — on the Pro plan,
change `vercel.json` to hourly and (optionally) split jobs back out:

```json
{ "crons": [{ "path": "/api/cron/run", "schedule": "0 * * * *" }] }
```

No application code changes — only the schedule string. The per-job routes
`/api/cron/nudge` and `/api/cron/publish-reminder` still exist for manual or
granular triggering.

### Production env checklist

Required — the app won't fully work without these:

- [ ] `DATABASE_URL` — Supabase pooled connection string (port 6543)
- [ ] `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `GEMINI_API_KEY` — default AI provider (or set `AI_PROVIDER=groq` + key)
- [ ] `AI_PROVIDER`, `AI_MODEL_DRAFT`, `AI_MODEL_CRITIQUE`, `AI_MODEL_EXTRACT`
- [ ] `EMBEDDINGS_PROVIDER`, `EMBEDDINGS_MODEL`
- [ ] `RESEND_API_KEY` — transactional email
- [ ] `APP_URL` — canonical https URL of the deploy (used in emails/links)
- [ ] `CRON_SECRET` — long random string; Vercel sends it to cron routes
- [ ] `ADMIN_EMAILS` — comma-separated allowlist for `/admin`

Billing (Dodo Payments — Milestone D). When all of these are set, checkout and
webhooks run through Dodo; keep `DODO_MODE=test` until launch:

- [ ] `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`
- [ ] `DODO_PRODUCT_SOLO`, `DODO_PRODUCT_STUDIO`, `DODO_PRODUCT_FOUNDING`
- [ ] `DODO_LINK_SOLO`, `DODO_LINK_STUDIO`, `DODO_LINK_FOUNDING` — hosted links
- [ ] `DODO_MODE` (`test` | `live`)
- [ ] `FOUNDING_LIMIT` — total founding seats (default 20)

See **Checkout (Dodo Payments)** below for the dashboard setup that pairs with
these vars.

Optional:

- [ ] `GROQ_API_KEY` (+ `AI_MODEL_FALLBACK`) — automatic fallback provider
- [ ] `EMAIL_FROM` — verified sender; defaults to Resend's sandbox
- [ ] `EMAIL_DAILY_CAP` — per-workspace daily email cap (default 100)
- [ ] `PAYMENT_LINK_STUDIO` / `PAYMENT_LINK_SOLO` — manual billing fallback links

### Checkout (Dodo Payments)

Checkout uses Dodo **hosted static payment links** (one per plan), and the
**webhook is the source of truth** for upgrades — the redirect is never trusted
as proof of payment.

1. **Static links** — in Dodo → Products, copy each product's payment link into
   `DODO_LINK_SOLO` / `DODO_LINK_STUDIO` / `DODO_LINK_FOUNDING`. Each plan's CTA
   (`/checkout?plan=…`) appends, per Dodo's static-link spec:
   - `redirect_url` → `${APP_URL}/checkout/success?plan=<plan>`
   - `metadata_workspace_id` + `metadata_user_email` (logged-in buyers), and the
     `email` prefill. Logged-out landing buyers carry no workspace id — the
     webhook records those as *unclaimed* and reconciles on the buyer's next
     login by email.
   - The product id in each link **must** match the matching `DODO_PRODUCT_*`,
     since the webhook maps the payload's `product_id` back to a plan.
2. **Return URL** — if your Dodo account whitelists return URLs, add
   `${APP_URL}/checkout/success` (and `http://localhost:3000/checkout/success`
   for local testing).
3. **Webhook** — register `${APP_URL}/api/billing/webhook` in Dodo (Developer →
   Webhooks) and put its signing secret in `DODO_WEBHOOK_SECRET`. It handles
   `subscription.active`/`renewed` (grant), `cancelled`/`expired`/`failed`
   (downgrade to Solo, clear founding), and `payment.failed` (notify).
4. **Stay in test mode** — keep `DODO_MODE=test` until Human Gate D passes; flip
   to `live` (with live keys + live links) only after the test-mode run is
   verified end to end.

### Backups (runbook)

Daily Postgres backup, gzipped and pruned after 14 days:

```
DATABASE_URL=… ./scripts/backup.sh          # or: npm run backup
```

Schedule it via cron/launchd (or a CI scheduled job). Restore into an **empty**
database:

```
gunzip -c backups/ghostdesk-YYYYmmdd-HHMMSS.sql.gz | psql "$DATABASE_URL"
```

Supabase also keeps automatic backups on paid tiers; this script is a portable
extra you control.

### Error monitoring

`instrumentation.ts` captures server errors centrally (`onRequestError`). To
ship them to Sentry's free tier, install `@sentry/nextjs` and forward `err`
from that hook using a `SENTRY_DSN` env var.

## Project docs

- `SPEC.md` — complete product specification (source of truth)
- `TASKS.md` — build checklist and milestones
- `CLAUDE.md` — working agreement and guardrails
