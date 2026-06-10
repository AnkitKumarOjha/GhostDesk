# SPEC.md — GhostDesk v1 (complete product specification)

## 1. Overview

GhostDesk is the operating system for LinkedIn ghostwriters and personal-branding
freelancers managing 3–15 clients. It replaces the Google-Docs-plus-Slack-screenshots
workflow with: per-client voice profiles, AI-assisted drafting that sounds like the
client, a no-login approval link clients open on their phone, automatic approval
nudges, an approved-posts queue, and white-label monthly reports.

Positioning: "We never touch your LinkedIn account." No browser extension, no
automation, no ban risk. Publishing is manual by design.

Buyers: solo ghostwriters and 1–3 person studios billing $500–$10k/month per client.
They are writers, not developers. Friction kills activation.

## 2. Personas and access model

- Ghostwriter (authenticated user): owns a workspace, manages clients, drafts,
  approvals, metrics, reports, billing.
- Client (NO account, NO login): interacts only through tokenized approval links
  and the shared report view. Must work flawlessly on mobile.

## 3. Plans and gating

- Solo — $49/mo: up to 5 clients. Pillars 1–3 (Client OS, Voice engine, Approvals).
- Studio — $119/mo: unlimited clients + white-label (logo + accent color on
  approval pages and reports) + report generator.
- Founding — $290/yr flag on the account: Studio features, price locked. Applied
  manually by admin for the first ~20 customers.
- Gating enforced server-side (client count on create; white-label fields hidden
  and ignored for Solo). Payment provider abstracted behind `lib/billing/`
  (merchant-of-record style checkout + webhook → subscriptions table). v1 may
  launch with manual payment links + admin toggle; the abstraction must allow that.

## 4. Feature spec

### Pillar 1 — Client OS

4.1 Workspaces and clients
- CRUD clients: name, headline/role, company, LinkedIn URL (reference only),
  timezone, contact email (for approval links), notes, posting cadence target
  (posts/week), status (active/paused/archived).
- All data strictly scoped per workspace (Supabase RLS).

4.2 Pipeline (kanban) per client
- Post statuses: idea → draft → in_review → approved → published. Drag between
  columns; status changes are recorded with timestamps (status_history).
- Master calendar across all clients (month + week views) showing scheduled_for
  dates color-coded by client.

4.3 "Needs attention" dashboard (home screen)
- Sections: drafts awaiting my edit; approvals pending (with hours waiting and
  nudge status); changes requested (client commented); due this week vs cadence
  target; recently approved → ready to publish.
- Each row deep-links to the post.

### Pillar 2 — Voice engine

4.4 Voice ingestion
- Per client: paste 10–30 past LinkedIn posts (bulk textarea, split on a
  delimiter, or one-by-one). Stored as `client_posts` with text, optional URL,
  optional perf note (e.g. "did well"). Editable/deletable.
- Embedding computed per past post on save (see §6 AI). Stored as float array
  (jsonb) for v1; cosine similarity computed in app code (N ≤ 50 per client, fine).

4.5 Tone quiz (5 questions, shown at client creation)
1. Three opinions this client actually holds (free text)
2. Words/phrases they would NEVER use (free text → per-client banned list)
3. Sentence style: punchy and short / flowing and long / mixed
4. Emoji policy: never / rarely / often (and which ones)
5. How do their posts usually end? (question / CTA / statement / story close)

4.6 Voice spec (the structured artifact — core IP)
- One-time extraction run over client_posts + tone quiz → versioned JSON stored
  in `voice_specs`:
  - sentence_stats: avg length, distribution (short/medium/long %), paragraph
    style (1-line vs blocks)
  - hooks: recurring opening patterns with 2–3 verbatim examples
  - formatting: line-break habits, list usage, emoji policy + observed emojis,
    capitalization quirks, punctuation quirks (e.g. ellipses, dashes)
  - vocabulary: signature words/phrases (use), banned words (never use; merged
    with quiz answers + global AI-tell blacklist)
  - opinions_and_stances: list from quiz + inferred from posts
  - story_patterns: how they tell stories (first person anecdote, client story,
    contrarian take, data point + lesson, etc.)
  - cta_style: how posts end
  - topics: recurring themes
- UI: rendered as an editable form (every field human-correctable). Saving edits
  creates a new version with `source = 'human'`. Show a friendly summary card
  ("Direct, contrarian, short sentences, hates emojis").

4.7 Generation pipeline (multi-pass; full detail in §6)
- Input: client, topic/brief (free text), optional angle, optional length target.
- Steps: retrieve top-3 similar client_posts by embedding → DRAFT pass (cheap
  fast model; voice spec + exemplars + brief) → CRITIQUE pass (separate call:
  score draft against voice spec + AI-tell blacklist; list violations) →
  REWRITE pass (apply critique). Return final + the critique notes (collapsed
  "what the voice check fixed" UI).
- Also expose: "Rewrite selection in voice" and a standalone "Voice check"
  action on any draft (runs critique only, shows flags inline).
- Generate 1 or 3 variants (user choice; default 1 to save tokens).

4.8 Edit-diff flywheel
- When a post moves draft → in_review, snapshot `ai_draft_text` vs
  `sent_text`; store diff summary row in `edit_diffs` (client_id, post_id,
  raw diff, LLM one-line pattern summary e.g. "shortened sentences, removed
  emojis, added question ending").
- When a client requests changes, store their comments linked to the post.
- Weekly (or on demand) "Voice tune-up" screen per client: shows accumulated
  patterns and proposes specific voice spec field updates; ghostwriter
  accepts/rejects each → new spec version with `source = 'flywheel'`.

### Pillar 3 — Approval magic link (the wedge)

4.9 Sending for review
- From the editor: "Send for approval" → creates `approval_links` row
  (token: 32-byte crypto-random base64url; status active; optional expiry
  default 14 days; revocable; one active link per post — resending revokes
  the old token and issues a new one) → emails the client (Resend) with the
  link; also shows a copy button so the ghostwriter can send it on WhatsApp
  themselves. Post status → in_review; `sent_text` snapshot saved.

4.10 Client approval page (public, tokenized, mobile-first)
- Server-rendered, no login, minimal JS, fast on bad connections.
- Shows: ghostwriter branding (Studio: logo + accent color; Solo: GhostDesk
  neutral), client name greeting, the post in a pixel-faithful LinkedIn-style
  card (avatar placeholder, name, headline), with a toggle: mobile preview
  (truncate at ~140 chars / first 3 lines with "...see more", approximate and
  documented as approximate) vs full text. Preserve exact line breaks.
- Actions: Approve (one tap → confirm) or Request changes (textarea, plus
  optional inline comment per paragraph: tap a paragraph → attach note).
- After action: thank-you state; link becomes read-only for that decision.
- Audit trail: record decision, typed name (prefilled with client name,
  editable), timestamp, user agent; display "Approved by Rahul · May 4, 9:12 PM"
  on the post forever.
- Rate limiting + no indexing (robots noindex) + token never appears in logs.

4.11 Notifications and auto-nudge
- Ghostwriter notified (email + in-app dashboard) on approve / changes requested.
- Auto-nudge: Vercel Cron (hourly) finds in_review posts with no decision at
  24h and 48h since send → polite reminder email to client (max 2 nudges,
  toggleable per client and per link). Nudge history visible on the post.

4.12 Approved queue and manual publish
- Approved posts list, sorted by scheduled_for. Each row: "Copy post" button
  (clipboard with preserved \n line breaks, no markdown), "Open LinkedIn"
  shortcut, and "Mark as published" (sets published_at).
- Publish reminder email to the ghostwriter on the morning of scheduled_for
  (cron) listing that day's approved posts.
- 3,000-character LinkedIn limit warning in editor and queue.

### Pillar 4 — Proof of value

4.13 Metrics entry
- Per published post, a 30-second form: impressions, reactions, comments,
  reposts, DMs received, leads/conversations started, meetings booked. All
  optional ints; editable later; entered_at recorded.

4.14 White-label monthly report (Studio)
- Per client per month: auto-compiled page — posts published, totals and
  per-post table, best post (by impressions) shown as a LinkedIn-style card,
  pipeline section (DMs, leads, meetings — framed first, per 2026 buyer
  expectations), and a short auto-drafted narrative summary (one LLM call,
  editable before sharing).
- Branding: ghostwriter logo upload (Supabase storage) + accent color.
- Output v1: a clean print-styled route (A4) → browser "Save as PDF", plus a
  tokenized read-only share link for the client. Server-side PDF is a later
  enhancement, not v1.

### Cross-cutting

4.15 Onboarding (the 10-minute aha)
Guided first-run: create client → paste 10 posts → tone quiz → voice spec card
appears → generate 3 drafts on a suggested topic → "Send the approval link to
your own phone and tap Approve" (explicit step; can send to own email) →
dashboard. Checklist persists until completed. Activation event fires on first
approval link sent to a real client email (≠ user's own).

4.16 Instrumentation (events table from day 1)
Event names: signup, onboarding_step_completed(step), client_created,
voice_posts_added(count), voice_spec_created, voice_spec_edited(source),
draft_generated(variants, model), voice_check_run, approval_link_sent
[ACTIVATION], approval_nudge_sent(n), approval_decided(decision,
hours_to_decision), edits_per_draft(chars_changed_ratio), post_published,
metrics_entered, report_generated, plan_changed, churn_reason(text on cancel).
Minimal /admin page (env-gated email allowlist): activation rate, approved
posts/week (north star), median time-to-approval, edits-per-draft trend.

4.17 Settings
Profile, workspace name, branding (Studio), per-client nudge toggle, default
model display (read-only), billing status, data export (JSON dump of own
workspace), delete account.

## 5. Non-goals for v1 (explicitly cut — do not build)

Auto-publishing or any LinkedIn API/cookie/extension integration; analytics
scraping; AI image or carousel generation; team seats/roles; engagement or
commenting tools; Zapier/Slack/Notion integrations; native mobile apps;
"undetectable AI" claims anywhere in UI or copy (we say "voice fidelity").

## 6. AI pipeline (implementation detail)

6.1 Adapter
- `lib/ai/` wraps Vercel AI SDK. Env: AI_PROVIDER (gemini|groq|anthropic|openai),
  AI_MODEL_DRAFT, AI_MODEL_CRITIQUE, AI_MODEL_EXTRACT, EMBEDDINGS_PROVIDER/MODEL.
- Default: Gemini Flash-class on free tier for all passes; Groq open-model
  fallback. Use prompt caching where the provider supports it (voice spec +
  exemplars are the static prefix). Log token usage per call into events meta.

6.2 Prompts (seed versions; iterate via evals)
- EXTRACTOR: input = client_posts + tone quiz → output = voice spec JSON
  matching §4.6 exactly (use JSON mode/schema). Must quote verbatim examples
  from the posts for hooks and signature phrases, never invent.
- DRAFT: system = voice spec (rendered compactly) + 3 exemplars + global rules
  ("write AS the client, first person; obey banned list; match sentence stats
  and formatting; no hashtag walls; ≤3000 chars; output post text only").
  User = brief/topic/angle/length.
- CRITIQUE: input = draft + voice spec + blacklist → output JSON: violations
  [{type: ai_tell|banned_word|voice_mismatch|structure, excerpt, why, fix}],
  voice_match_score 0–100, rewrite_instructions. Then REWRITE applies it.
- AI-tell blacklist (seed; stored in DB, admin-editable, merged with per-client
  banned list): delve, tapestry, game-changer, unlock, unleash, elevate,
  harness, leverage (verb), seamless, robust, navigate the landscape,
  "In today's fast-paced world", "It's not just X, it's Y", "Let that sink in",
  "Here's the kicker", dive deep, skyrocket, revolutionize, "I'm humbled",
  perfectly parallel triads, three-emoji bullet spam (🚀✅💡), hashtag walls
  (>3), ending every post with "Thoughts?", em-dash overuse (>2 per post),
  every-sentence-its-own-line formatting unless the client actually does that.

6.3 Retrieval
- Embed brief → cosine vs client's past-post embeddings (in-app, jsonb arrays)
  → top 3 as exemplars. If <5 past posts exist, use all and flag low-data mode
  in the UI ("add more posts to improve voice").

6.4 Evals (lightweight, from week 1)
- `evals/` folder: for each test client (seeded fixtures), run pipeline on 5
  briefs; checks: zero blacklist hits in final, length within target ±20%,
  banned words absent, JSON validity for extractor/critique. Run via
  `npm run eval` manually before changing prompts. Blind "voice Turing test"
  is a manual founding-call ritual, not code.

## 7. Data model (Drizzle/Postgres)

users(id, email, name, created_at)
workspaces(id, owner_user_id, name, plan enum[solo,studio], founding bool,
  logo_url, accent_color, created_at)
clients(id, workspace_id, name, role_headline, company, linkedin_url, email,
  timezone, cadence_per_week int, notes, status, created_at)
client_posts(id, client_id, text, url, perf_note, embedding jsonb, created_at)
voice_specs(id, client_id, version int, spec jsonb, source enum[ai,human,flywheel],
  created_at)
posts(id, client_id, status enum[idea,draft,in_review,approved,published],
  brief, ai_draft_text, current_text, sent_text, scheduled_for date,
  published_at, char_count, created_at, updated_at)
status_history(id, post_id, from, to, at)
approval_links(id, post_id, token unique, status enum[active,revoked,decided],
  expires_at, created_at)
approvals(id, post_id, approval_link_id, decision enum[approved,changes],
  decided_name, comment, decided_at, user_agent)
post_comments(id, post_id, approval_id, paragraph_index int null, body, created_at)
nudges(id, approval_link_id, n int, sent_at)
edit_diffs(id, post_id, client_id, raw_diff text, pattern_summary, created_at)
metrics(id, post_id, impressions, reactions, comments, reposts, dms, leads,
  meetings, entered_at)
reports(id, client_id, month date, narrative text, share_token, created_at)
events(id, workspace_id, name, meta jsonb, created_at)
subscriptions(id, workspace_id, provider, external_id, status, current_period_end)
ai_blacklist(id, phrase, kind, active bool)

RLS: every table scoped through workspace ownership; public routes (approval
page, report share) resolve strictly by token via server code with service role,
never client-side queries.

## 8. Security and quality bar

- Tokens: crypto.randomBytes(32) base64url; constant-time compare; revoke on
  resend; expiry honored; rate-limit public endpoints (per-IP, per-token).
- Zod-validate all inputs; server-side plan gating; no secrets client-side.
- Email sending behind a queue-safe wrapper with per-workspace daily caps.
- Tests required for: token issue/verify/revoke/expire, plan gating, status
  transitions, blacklist matching, clipboard text formatting util.
- Accessibility: approval page usable with screen readers; never rely on
  unicode bold/italic in generated posts (flag if model produces it).

## 9. Environment

.env.example: DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
SUPABASE_SERVICE_ROLE_KEY, AI_PROVIDER, AI_MODEL_DRAFT, AI_MODEL_CRITIQUE,
AI_MODEL_EXTRACT, GEMINI_API_KEY, GROQ_API_KEY, EMBEDDINGS_PROVIDER,
EMBEDDINGS_MODEL, RESEND_API_KEY, APP_URL, ADMIN_EMAILS, CRON_SECRET.
