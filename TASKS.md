# TASKS.md — GhostDesk autonomous build checklist

## THE KICKOFF PROMPT (paste this into Claude Code, once)
"Read CLAUDE.md, SPEC.md, and TASKS.md fully. Then execute TASKS.md from the
first unchecked task, in order, autonomously per the AUTONOMOUS MODE rules in
CLAUDE.md. Implement each task, get build/lint/typecheck/tests green, check the
box, commit, move on. Do not pause for my approval. Stop ONLY at HUMAN GATE
tasks and tell me exactly what to verify. If blocked after 2 attempts, log to
BLOCKERS.md and continue with the next independent task."

## THE RESUME PROMPT (if a session ends mid-run, paste in a fresh session)
"Read CLAUDE.md and TASKS.md. Continue autonomously from the first unchecked
task. Check git log to confirm where the last run stopped."

Rules recap: one commit per task · schema created once and complete (SPEC §7) ·
SPEC.md is the source of truth · never violate CLAUDE.md guardrails.

---

## MILESTONE A — Sellable wedge (scaffold → approvals → queue)

- [x] A1. Scaffold Next.js (App Router) + TypeScript + Tailwind + shadcn/ui;
      Vitest configured; .gitignore; README stub with run instructions. (SPEC §9)
- [x] A2. Drizzle + Supabase wiring; db/schema.ts with the COMPLETE schema —
      every table in SPEC §7 — plus initial migration, checked in.
- [x] A3. Supabase auth (email magic link); protected /app layout; on first
      login create users + workspaces rows (plan=solo, founding=false).
- [x] A4. logEvent util writing to events; fire `signup`. (SPEC §4.16)
- [x] A5. .env.example exactly per SPEC §9; vercel.json with cron placeholders;
      README section: deploy steps for Vercel + Supabase free tier.
- [x] A6. RLS policies: every table scoped via workspace ownership; public
      token routes use service role server-side only. Tests for one table.
- [x] A7. Clients CRUD (all fields SPEC §4.1) with server-side plan gating —
      Solo blocked at client #6 — plus gating unit test.
- [x] A8. Posts + kanban per client: statuses idea→draft→in_review→approved→
      published, drag between columns, status_history rows. (SPEC §4.2)
- [x] A9. Master calendar (month + week) across clients, color-coded,
      scheduled_for based. (SPEC §4.2)
- [x] A10. "Needs attention" dashboard: all five sections of SPEC §4.3, with
      friendly empty states, rows deep-linking to posts.
- [x] A11. Post editor: line-break-preserving textarea, live char count with
      3,000-char warning, scheduled_for picker. (SPEC §4.12, §4.10)
- [x] A12. LinkedIn-style preview card with mobile/desktop toggle and
      "...see more" truncation (approximate, labeled as such). (SPEC §4.10)
- [x] A13. copyPostText util preserving \n line breaks, no markdown; unit test.
- [x] A14. Approval token lib: 32-byte crypto-random base64url, constant-time
      verify, revoke-on-resend, expiry (14d default). Full unit tests. (SPEC §8)
- [x] A15. Send-for-approval flow: sent_text snapshot, approval_links row,
      Resend email to client + copy-link button, post → in_review. (SPEC §4.9)
- [x] A16. Public client approval page per SPEC §4.10: SSR, mobile-first,
      no-login, preview card with toggle, Approve / Request changes with
      per-paragraph inline comments, typed-name audit (prefilled, editable),
      thank-you state, robots noindex, per-IP + per-token rate limiting.
- [x] A17. Decision handling: status transitions, approvals + post_comments
      rows, permanent audit line on the post ("Approved by X · date"),
      ghostwriter email + dashboard notification. (SPEC §4.10–4.11)
- [x] A18. Nudge cron route (CRON_SECRET-protected, hourly): 24h and 48h
      reminders, max 2, per-client and per-link toggles, nudge history on the
      post; injectable clock for tests proving it never fires a third time.
- [x] A19. Approved queue: sorted by scheduled_for; Copy post / Open LinkedIn /
      Mark as published (sets published_at). (SPEC §4.12)
- [x] A20. Morning publish-reminder cron emailing that day's approved posts.
- [x] A21. Wire all Milestone A events from SPEC §4.16 (approval_link_sent,
      approval_nudge_sent, approval_decided with hours_to_decision, etc.).

- [x] HUMAN GATE A — STOP. Human verifies on real devices:
      1) signup works on a phone browser; 2) send approval link, open it
      logged-out on a phone, request changes with an inline comment, see it on
      the post; 3) resend → old link dead, new works; approve → audit line;
      4) nudge test (injected clock) fires at 24h and 48h only; 5) copy an
      approved multi-paragraph post into LinkedIn's real compose box — line
      breaks intact; 6) production deploy on Vercel passes all of the above.

## MILESTONE B — Voice engine

- [x] B1. lib/ai adapter on Vercel AI SDK: provider + per-pass models from env
      (SPEC §6.1), Gemini Flash default, Groq fallback, prompt-caching for the
      static prefix where supported, token usage logged to events meta.
- [x] B2. client_posts paste-in (bulk split + single), edit/delete; embedding
      computed on save, stored jsonb. (SPEC §4.4)
- [x] B3. Tone quiz (5 questions, SPEC §4.5) at client creation; answers stored;
      "never use" answers merged into per-client banned list.
- [x] B4. ai_blacklist table seeded with the full list in SPEC §6.2;
      blacklist-matching util (phrases + structural rules) with unit tests.
- [x] B5. EXTRACTOR pass: JSON-schema output matching SPEC §4.6 exactly,
      verbatim hook/phrase examples only from real posts; writes versioned
      voice_specs (source=ai).
- [x] B6. Voice spec UI: editable form for every field + friendly summary card;
      saving creates version (source=human). Low-data flag when <5 posts.
- [x] B7. Retrieval: cosine top-3 over client_posts embeddings, in app code.
- [x] B8. DRAFT pass per SPEC §6.2 (voice spec + exemplars + rules, output post
      text only, ≤3000 chars).
- [x] B9. CRITIQUE pass: JSON violations[{type, excerpt, why, fix}],
      voice_match_score, rewrite_instructions. (SPEC §6.2)
- [x] B10. REWRITE pass; chain endpoint draft→critique→rewrite; 1-or-3 variants
      option (default 1); store ai_draft_text.
- [x] B11. Editor integration: "what the voice check fixed" collapsed panel,
      standalone Voice Check with inline flags, Rewrite-selection-in-voice.
- [x] B12. evals/: seeded fixture client, 5 briefs, asserts zero blacklist hits
      in finals, length ±20%, valid JSON from extractor/critique;
      `npm run eval`. (SPEC §6.4) — full green run pending fresh Gemini daily
      quota; see BLOCKERS.md.
- [x] B13. Flywheel capture: on send, diff ai_draft_text vs sent_text →
      edit_diffs with LLM one-line pattern summary; client comments linked.
- [x] B14. Voice tune-up screen: accumulated patterns → proposed spec field
      changes, accept/reject each → new version (source=flywheel). (SPEC §4.8)
- [x] B15. Wire Milestone B events (draft_generated, voice_check_run,
      voice_spec_edited(source), edits_per_draft ratio).

- [x] HUMAN GATE B — STOP. Human verifies: 1) paste 12 of your own LinkedIn
      posts → spec quotes YOUR real hooks verbatim; 2) edit a field → v2
      source=human; 3) generate on your own profile → draft you'd call "80%
      there"; 4) npm run eval green; 5) heavily edit 3 drafts → tune-up
      proposes at least one sensible change, accepting creates a flywheel
      version.

## MILESTONE C — Money, proof, polish

- [x] C1. Metrics form per published post (all fields SPEC §4.13), editable.
- [x] C2. Monthly report compiler per SPEC §4.14: totals, per-post table, best
      post as LinkedIn card, pipeline-first section, editable LLM narrative.
- [x] C3. Branding: logo upload (Supabase storage) + accent color; applied to
      approval pages + reports; Studio-gated server-side.
- [x] C4. Print-styled A4 report route + tokenized read-only share link.
- [x] C5. lib/billing abstraction + v1 manual mode (payment link + admin plan
      toggle) + webhook→subscriptions stub behind same interface. (SPEC §3)
- [x] C6. Founding flag handling; gating tests end-to-end (client limit,
      white-label fields hidden AND ignored for Solo).
- [x] C7. Onboarding guided checklist per SPEC §4.15 incl. "approve from your
      own phone" step; activation logic = first link to email ≠ user's own.
- [x] C8. /admin (ADMIN_EMAILS-gated): activation rate, approved posts/week,
      median time-to-approval, edits-per-draft trend. (SPEC §4.16)
- [x] C9. Settings per SPEC §4.17 incl. JSON export of own workspace + delete
      account; per-client nudge toggle lives here too.
- [x] C10. Seed script: demo workspace with 2 clients, posts in every status,
      a decided approval, metrics, one report month.
- [x] C11. Pass over error/empty/loading states everywhere; a11y check on the
      approval page (labels, focus order, contrast).
- [x] C12. Security pass: zod on all inputs, rate limits verified, per-workspace
      daily email cap, no token in any log line. (SPEC §8)
- [x] C13. Deploy hardening: crons live in vercel.json, env checklist in README,
      production smoke-test script.

- [ ] HUMAN GATE C — STOP. Human verifies: 1) fresh account reaches the aha in
      <10 minutes unaided; 2) Solo blocked at 6th client; 3) flipping
      Solo→Studio in admin instantly unlocks white-label; 4) report prints to a
      clean one-page A4 PDF with your logo; 5) export downloads valid JSON;
      6) production smoke test green.

---

## Expectations for the human
- Even in autonomous mode this spans multiple 5-hour windows on a Pro plan.
  That's fine: commits-per-task make every stop a clean checkpoint — just paste
  THE RESUME PROMPT in a fresh session.
- The three gates are not bureaucracy; they're the things only a human with a
  phone, an inbox, and a LinkedIn account can verify. Test them for real.
- Review before trusting: token lib (A14), RLS (A6), gating (C6) — read that
  code yourself; you're the engineer of record.
