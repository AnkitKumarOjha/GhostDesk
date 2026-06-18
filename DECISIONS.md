# DECISIONS.md — choices not explicitly covered by SPEC.md

- **users.id mirrors the Supabase auth user id** (uuid PK, no default). On first
  login we insert the auth uid directly, so app tables join to auth identity
  without a mapping table. (A2)
- **events.workspace_id is nullable** so events can be recorded before a
  workspace exists (e.g. mid-signup failures). Normal events always set it. (A2)
- **status_history.from is nullable** to record the initial transition into
  `idea` at post creation. (A2)
- **Drizzle driver: postgres-js** with `prepare: false` for compatibility with
  Supabase's transaction-mode pooler; single shared client across dev hot
  reloads. (A2)
- **Supabase env vars are server-side only** (`SUPABASE_URL`, not
  `NEXT_PUBLIC_*`) — exact names from SPEC §9. All auth and data access happen
  server-side; no browser Supabase client exists. (A3)
- **Archived clients don't count toward the Solo plan limit** — archiving a
  client frees the slot, which matches the natural expectation of "up to 5
  clients". (A7)
- **"Changes requested" sends the post back to `draft`** — it needs the
  ghostwriter's edit before re-sending, and the dashboard's
  changes-requested section keys off the latest approval decision. (A17)
- **Email degrades gracefully**: a missing `RESEND_API_KEY` (or send failure)
  never fails the mutation — the UI falls back to "copy the link yourself".
  Optional `EMAIL_FROM` env overrides the default Resend sender. (A15)
- **`ai_call` event name added beyond the SPEC §4.16 list** — §6.1 requires
  token usage "logged per call into events meta"; a dedicated event per AI call
  is the most direct, queryable shape. Meta carries pass/provider/model/tokens/
  duration, never prompt text. (B1)
- **Groq fallback model is configurable via optional `AI_MODEL_FALLBACK`**
  (default `llama-3.3-70b-versatile`). SPEC names Groq as fallback but no model;
  fallback activates only when `GROQ_API_KEY` is set and primary ≠ groq. (B1)
- **Anthropic/OpenAI API keys use the SDK-standard env names**
  (`ANTHROPIC_API_KEY`/`OPENAI_API_KEY`) — SPEC §9 only lists Gemini/Groq keys,
  but §6.1 allows those providers; the AI SDK reads its standard names. (B1)
- **Voice post ingestion limits and degradation** — bulk paste splits on a
  line of 3+ dashes (`---`), capped at 50 posts per paste and 6,000 chars per
  post (SPEC says 10–30 posts; caps are generous guards). Embedding failures
  (missing key/quota) save the post with `embedding = null` instead of failing
  the mutation — retrieval skips those, re-saving recomputes. (B2)
- **Tone quiz stored as `clients.tone_quiz` jsonb** (migration 0004) — SPEC §7
  doesn't name a home for quiz answers; a jsonb column on clients is the
  simplest fit since the quiz is per-client and edited with the client form.
  The "never use" answer stays raw text; `parseBannedPhrases()` derives the
  per-client banned list wherever it's merged (blacklist matching, extractor).
  Quiz is optional and never blocks client creation. (B3)
- **Blacklist structural rules live in code, keyed in the DB** — detection
  logic (regex/heuristics) can't be a DB row, so `ai_blacklist` stores
  structural rule keys (kind=structural) acting as admin toggles, while
  `lib/blacklist.ts` implements detection. Seeded via migration 0005 with a
  unique phrase constraint for idempotent upserts. "leverage (verb)" is
  matched in all uses (no POS tagging); parallel-triad and
  one-line-per-sentence checks are documented approximations. (B4)
- **Voice spec keeps the global blacklist out of `banned_words`** — §4.6 says
  banned words merge quiz + global AI-tell list, but copying the global list
  into every spec version would go stale when admins edit `ai_blacklist`.
  Specs store quiz + model-observed bans; the global list is applied at
  critique/matching time for every client. Verbatim enforcement is code, not
  trust: non-verbatim hook examples and signature phrases are dropped
  post-extraction (hooks left empty are removed). (B5)
- **Generation chain stores results on the post** (migration 0006):
  `posts.ai_critique` keeps the chosen draft's voice-check notes (powers the
  "what the voice check fixed" panel) and `posts.ai_variants` holds unpicked
  variants until one is chosen — SPEC §7 has no home for either. The rewrite
  runs on the draft-pass model (no separate env var in SPEC §9). Rewrite is
  skipped when the critique is clean; after a rewrite, one bounded follow-up
  rewrite fires only if deterministic blacklist hits remain. 3-variant chains
  run in parallel. (B10)
- **Evals are a separate vitest project** (`evals/*.eval.ts`, own config,
  `npm run eval`) so the real-API suite never runs inside `npm test`. They use
  injected deps (no DB, no events) and a hand-written fixture client; briefs
  carry explicit length targets. (B12)
- **Reasoning models get a small budget on text passes** — observed live:
  gpt-oss-120b on Groq spent 2046/2048 output tokens on reasoning and returned
  an empty post. The adapter now sets Groq `reasoningEffort: "low"` and Gemini
  `thinkingBudget: 1024` for aiGenerateText (not for the JSON passes, which
  benefit from thinking), and draft/rewrite caps are 4096 tokens — big enough
  for thinking + a full post, small enough for Groq's 8k TPM free tier. (B12)
- **Groq fallback model is `openai/gpt-oss-120b`, not llama-3.3** — the
  critique/extract passes need `json_schema` structured outputs, which Groq's
  llama-3.3-70b rejects (observed live). (B12)
- **Tune-up proposals persist on `clients.tune_up_proposals`** (migration
  0007) so accept/reject works across two requests without client-side state.
  Proposals are limited to a fixed enum of string/list spec fields — hooks and
  numeric sentence stats are excluded from one-click acceptance (those belong
  in the full spec editor). Dismissing clears proposals without a new
  version. (B14)
- **Public token routes have no loading.tsx** — a streaming boundary makes
  Next send the 200 status before `notFound()` can run, so unknown/revoked
  tokens returned 200 with not-found UI. Removing the skeletons restores real
  404s on /approve/[token] and /report/[token] (verified by the smoke test).
  Found in C13; the approve skeleton had shipped earlier. (C13)
- **RLS tests assert the migration contract** (every schema table has RLS
  enabled + policies, detailed checks on `clients`) rather than spinning up a
  live Postgres, which unit tests can't assume. App server code connects as
  table owner and enforces workspace scoping in queries; RLS locks down the
  PostgREST anon/authenticated surface. (A6)

- **Dodo Payments via the lib/billing interface** (D2.1). Provider selected by
  env: when DODO_API_KEY/WEBHOOK_SECRET/PRODUCT_* are all set, getBillingProvider
  returns the Dodo provider; otherwise the manual link/admin-toggle fallback.
  The interface was extended: checkout is async (createCheckoutUrl creates a
  hosted session on click, never on page load), and parseWebhook returns a
  NormalizedWebhook { eventId, rawType, payload, billingEvent } so the route can
  dedupe by id and store raw payloads (D2.3). Founding = the founding product →
  Studio features + founding flag; product→plan mapping lives in lib/billing/
  config.ts. Only lib/billing/dodo.ts imports the Dodo SDK. (D2.1)

- **Auth bootstrap links by verified email** (Task 1). `ensureUserAndWorkspace`
  now looks up an existing user by email first and reuses that account +
  workspace, so signing in with Google, magic link, or email+password under one
  email never creates duplicate workspaces — even if Supabase issues distinct
  auth ids per provider. Refactored behind a `WorkspaceStore` interface so the
  no-duplicate logic is unit-tested without a live DB. (Task 1)
- **Branded confirmation/reset emails via admin generateLink** (Task 1). Email
  verification (signup) and password reset use the service-role
  `auth.admin.generateLink` to mint the action link, then send it through the
  existing Resend branded layout instead of Supabase's default templates.
  Resend-of-verification uses a branded magic link (confirms + signs in).
  Reset/resend never reveal whether an email exists. (Task 1)

- **Chat uses short polling, not browser realtime** (Task 3). The chat tables
  follow the app's server-only RLS pattern (no PostgREST policy), so a browser
  Supabase client can't read them for `postgres_changes`. Rather than expose
  chat via RLS, the widget and admin thread poll a server route (2.5s while
  open) — the instruction's allowed fallback, and consistent with how all data
  access in this app is server-side. The 20s auto-reply is posted lazily by the
  poll endpoint (no background job): exactly one per unanswered user message
  (a later admin/system message after it blocks a repeat). (Task 3)
- **Visitor conversation id is the bearer** (Task 3). Logged-out chat
  conversations (workspaceId null) are authorized by their unguessable UUID
  alone (like approval tokens), with per-IP rate limits on the public start /
  message / poll endpoints. Workspace conversations require the owner's session;
  admins (ADMIN_EMAILS) may access any conversation. Admin alert emails are
  throttled to once per conversation per 5 min via `admin_notified_at`. (Task 3)
- **Free plan rollout splits the enum add from its use.** Postgres forbids using
  a freshly-added enum value (`SET DEFAULT`/`UPDATE` with it) in the same
  transaction that runs `ALTER TYPE ... ADD VALUE`, and drizzle's migrator runs
  all pending migrations inside one transaction. So migration 0013 only adds the
  `free` value; setting the `workspaces.plan` default to `free` and backfilling
  unpaid ex-Solo workspaces happen in a separate one-off step,
  `scripts/backfill-free-plan.ts` (`npm run backfill:free`), run once after
  migrate. The schema keeps `.default("solo")` so drizzle's snapshot stays
  consistent (no migration sets the default); the bootstrap always writes
  `plan: "free"` explicitly, so the column default is just a safety net the
  backfill upgrades to `free`. Cancelled subscriptions now drop to `free`, not
  Solo. (Free-plan task)
