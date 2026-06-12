# TASKS_POLISH.md — Milestone D: end-user ready (final pre-launch code)

Scope: amazing landing page with clear pricing, Dodo Payments live through the
billing abstraction, revenue in /admin, notification system, and a readiness
sweep. App UI stays minimal-but-refined; the LANDING PAGE gets the full
design treatment. CLAUDE.md guardrails still apply — especially: no cut-list
features, no LinkedIn integrations, no fake anything.

Integrity rules for this milestone (non-negotiable):
- NO fabricated testimonials, logos, member counts, or "as seen on". The
  founding-spots counter must read from the database. Testimonial section
  renders ONLY if real testimonial rows exist; otherwise it is omitted.
- Dodo Payments in TEST MODE until Human Gate D passes. Verify webhook
  signatures. Idempotent webhook handling. Store raw events for audit.
- Claims on the landing page must match reality ("never touches your LinkedIn
  account", "export anytime", "30-day money-back") — if a claim isn't true in
  code, build the missing piece or cut the claim.

---

## D1 — Landing page

- [x] D1.1 New public route group: / (landing), /pricing (anchor or page),
      /legal/terms, /legal/privacy, /demo-approval (see D1.6). Static/SSR,
      no auth bundle leakage, fast LCP.
- [x] D1.2 Implement the page structure with the COPY section below, verbatim
      (placeholders only where marked):
      nav (logo, How it works, Pricing, Log in, CTA button) →
      HERO → PROBLEM → HOW IT WORKS (3 steps) → PILLARS (4) →
      TRUST ("We never touch LinkedIn") → LIVE DEMO (D1.6) →
      PRICING (3 cards + money-back badge + FAQ) →
      FINAL CTA → footer (legal, contact, made-by line).
- [x] D1.3 Apply the DESIGN BRIEF below. No generic SaaS template look.
- [x] D1.4 Hero visual: real product composition — client approval page in a
      phone frame, dashboard screenshot behind it. Build a small screenshot
      staging route with the seed data to capture clean images; no lorem.
- [x] D1.5 Voice-demo lead form ("Get a post written in your voice"): name,
      email, LinkedIn profile URL → leads table (migration) + email
      notification to ADMIN_EMAILS + thank-you state. Event: lead_created.
      This feeds the founder's manual demo motion — keep it frictionless.
- [x] D1.6 Live demo: /demo-approval renders the real client approval page
      with a hardcoded demo post in read-only demo mode (banner: "This is a
      live demo — decisions aren't saved"). Linked from landing: "Tap through
      a real approval page".
- [x] D1.7 SEO/meta: title/description, OG + Twitter cards with a generated
      OG image (post-card motif), favicon set, sitemap, robots. Verify the OG
      preview renders correctly when pasted into LinkedIn.
- [x] D1.8 Landing analytics events: landing_view, section_view(pricing),
      cta_click(location), checkout_start(plan), lead_created.

## D2 — Dodo Payments (through lib/billing)

- [x] D2.1 Add Dodo provider behind the existing lib/billing interface.
      Env: DODO_API_KEY, DODO_WEBHOOK_SECRET, DODO_PRODUCT_SOLO,
      DODO_PRODUCT_STUDIO, DODO_PRODUCT_FOUNDING, DODO_MODE=test|live.
      Read the official Dodo docs/SDK; do not invent endpoint shapes.
- [x] D2.2 Checkout: pricing cards → Dodo checkout (Solo monthly, Studio
      monthly, Founding yearly) with workspace id in metadata; success/cancel
      routes; success page triggers a welcome state, not just a redirect.
- [x] D2.3 Webhooks: signature-verified handler; idempotency by event id; map
      subscription lifecycle (created/active, renewed, payment failed,
      cancelled/expired) → subscriptions table + workspace.plan/founding;
      raw payloads into new payment_events table (migration). Unit tests with
      recorded fixture payloads.
- [x] D2.4 Founding spots: FOUNDING_LIMIT=20 env; counter on landing =
      limit minus active founding subs (cached 60s). At limit, founding card
      flips to "Founding round closed — join Studio" automatically.
- [x] D2.5 Manage billing: settings link to Dodo customer portal if available,
      else cancel/change instructions + mailto. Plan changes reflected on next
      webhook. Keep the v1 manual admin toggle as fallback, same interface.

## D3 — Admin revenue panel (/admin, extend existing)

- [x] D3.1 Revenue overview: MRR (yearly plans normalized /12), ARR, active
      subs by plan, founding count vs limit, new subs this week, cancellations
      this month, failed payments needing attention. Note on page: "Dodo
      dashboard is the source of truth; this is directional."
- [x] D3.2 Revenue timeline chart (MRR by week since launch) from
      subscriptions + payment_events.
- [x] D3.3 Customers table: workspace, plan, status, started, next renewal,
      LTV-to-date; link to Dodo customer. Recent payment_events feed.
- [x] D3.4 Keep product metrics adjacent (activation rate, approved posts/wk,
      median time-to-approval) so money and usage read together.

## D4 — Notifications & completion feedback

- [x] D4.1 Toast system (success/error/info) wired to EVERY mutation: saves,
      sends, status moves, copies ("Copied — paste into LinkedIn"), settings.
      Errors are specific and human, never raw exceptions.
- [x] D4.2 In-app notification center (bell + unread badge): approval decided,
      changes requested, nudge sent, payment failed, founding member joined
      (admin only). notifications table (migration), mark-read, last 30 days.
- [ ] D4.3 Email templates unified (react-email or equivalent): one branded
      layout for approval request, nudges, decision notice, morning publish
      reminder, welcome-after-checkout, lead notification. Plain-text
      fallbacks. Send welcome email on first subscription webhook.
- [ ] D4.4 Async job feedback: voice extraction and 3-pass generation show
      progress states ("Reading 12 posts… building voice spec…") instead of
      spinners; failure states offer retry.

## D5 — Refinement sweep (app UI: refine, don't redesign)

- [ ] D5.1 Design tokens pass: one spacing scale, one type scale, consistent
      card/button/input variants, visible focus states everywhere.
- [ ] D5.2 Skeleton loaders on dashboard/kanban/calendar; optimistic kanban
      drag; empty states with a next-action button on every screen.
- [ ] D5.3 Error boundaries + friendly 404/500; client approval page tested at
      320px width and slow 3G; report A4 print re-verified after restyle.
- [ ] D5.4 Onboarding revisit: aha flow with new toasts/notifications still
      under 10 minutes; copy pass over every onboarding string.
- [ ] D5.5 Legal/trust minimum: terms + privacy pages (clear-language
      template, marked "review before scale"), support contact in footer and
      app, data-export reachable from settings.
- [ ] D5.6 Ops: Sentry (or equivalent free tier) for errors, daily pg_dump
      backup script + README runbook, rate-limit re-verify on public routes,
      env checklist for Vercel updated, production smoke-test script extended
      to checkout-in-test-mode.
- [ ] D5.7 Lighthouse: landing ≥90 performance / accessibility / SEO on
      mobile emulation; fix what fails.

- [ ] HUMAN GATE D — STOP. Human verifies:
      1) landing on a real phone: reads clean, hero loads fast, demo approval
      page works logged-out; 2) pricing is understandable in 10 seconds by a
      non-technical friend (actually ask one); 3) test-mode checkout for each
      plan end-to-end → correct plan unlocked, welcome email received;
      4) cancel in test mode → downgrade via webhook; 5) founding counter
      decrements on purchase; 6) /admin MRR matches Dodo test dashboard;
      7) voice-demo form → lead stored + email arrives; 8) bell shows a real
      approval decision; 9) OG card renders when the URL is pasted into a
      LinkedIn post draft; 10) Lighthouse scores pass. Then: switch
      DODO_MODE=live, real keys, one real $1-style live test if Dodo allows,
      and CODE FREEZE — bug fixes only until 10 paying users.

---

## COPY (final — implement verbatim, placeholders marked)

NAV CTA: "Claim a founding spot"

HERO
H1: "Stop chasing approvals. Start sounding exactly like your clients."
Sub: "GhostDesk is the back office for LinkedIn ghostwriters — a voice engine
trained on each client, no-login approval links they tap on their phone, and
white-label reports that keep retainers alive. We never touch your LinkedIn
account."
Primary CTA: "Claim a founding spot — $290/yr"
Secondary CTA: "Get a post written in your voice" (→ lead form)
Microcopy under CTAs: "[N] of 20 founding spots left · 30-day money-back"

PROBLEM (section title: "Your real job has become chasing approvals")
"Drafts live in Google Docs. Feedback arrives in Slack, WhatsApp, and one
voice note. Clients go quiet for four days, then rewrite the hook at 11pm.
You're a writer spending a third of the week being a project manager."

HOW IT WORKS
1. "Teach it the voice" — "Paste 10 of your client's posts. GhostDesk builds
   an editable voice profile — their hooks, their rhythm, their banned words."
2. "Draft in minutes, in their voice" — "Every draft passes a voice check
   that strips anything that smells like AI. You edit, you stay the writer."
3. "Approval in one tap" — "Your client gets a link. No login. They see the
   post exactly as LinkedIn renders it and tap Approve — or comment on the
   exact paragraph. Silent for 48h? GhostDesk nudges them politely for you."

PILLARS (short cards)
- "Client workspaces" / "Every client separated: pipeline, calendar, voice,
  history. A morning dashboard that shows exactly what needs you."
- "A voice engine that learns" / "Every edit you make trains the profile.
  By post 20, drafts land 80% done."
- "Approvals that close themselves" / "Magic links, paragraph comments,
  automatic nudges, and a permanent 'Approved by' record."
- "Reports that defend your retainer" / "Monthly white-label reports framed
  around pipeline — DMs, leads, meetings — not vanity metrics."

TRUST (section title: "We never touch your LinkedIn account")
"No browser extension. No automation. No login with LinkedIn. GhostDesk can't
get your account — or your client's — restricted, because it never connects
to LinkedIn at all. You copy, you post, you stay in control. Export all your
data anytime."

PRICING (section title: "Pricing that's obvious")
Solo — $49/mo: "Up to 5 clients · voice engine · approval links + nudges ·
pipeline & calendar". CTA: "Start Solo".
Studio — $119/mo: "Unlimited clients · everything in Solo · white-label
approval pages & reports · your logo, your colors". CTA: "Start Studio".
Founding — $290/yr (highlighted, "[N] of 20 left"): "Everything in Studio ·
price locked forever · voice profiles set up with you personally · direct
line on the roadmap". CTA: "Claim a founding spot".
Badge row under cards: "30-day money-back, no questions · cancel anytime ·
export everything · payments handled securely by our merchant of record".

FAQ
Q: "Will my clients know AI is involved?" A: "You edit every word before
anyone sees it, the voice check strips AI-isms, and nothing ever posts
automatically. Your clients see a clean approval page with your branding —
you stay the writer; GhostDesk is leverage."
Q: "Is this safe for my LinkedIn account?" A: "Yes — by architecture, not
promise. No extension, no automation, no LinkedIn connection at all. There is
nothing to ban."
Q: "How is this different from Taplio or AuthoredUp?" A: "Those are solo
posting tools. GhostDesk is the client side: per-client voice profiles,
no-login approvals, automatic nudges, and white-label reports. Some members
run both."
Q: "How does the voice engine learn?" A: "It starts from 10+ real posts and a
short tone quiz, then learns from every edit you make and every client
comment. You can see and edit everything it believes about the voice."
Q: "What exactly do founding members get?" A: "Studio features, $290/yr
locked forever, personal voice-profile setup for all your clients on a call,
and a direct line that shapes the roadmap. 20 seats, then it's gone."
Q: "What if it's not for me?" A: "30-day full refund, no questions, and you
can export your data anytime — drafts, voice profiles, history."
Q: "Do you post to LinkedIn for me?" A: "No, on purpose. One-tap copy with
formatting intact, and a morning reminder of what's approved. Manual
publishing is what keeps accounts safe."
Q: "Invoices and international cards?" A: "Checkout and invoices are handled
by our merchant of record, with international cards and local taxes done
properly."

FINAL CTA
"Your next client review could be one tap. [N] founding spots left."
Button: "Claim a founding spot — $290/yr"

FOOTER made-by line: "Built in public by [name] — say hi on LinkedIn."

## DESIGN BRIEF (landing page)

Feel: editorial and confident — a tool made by someone who respects writing.
Ink-on-paper, not SaaS-gradient. Reference points: Linear's restraint, a
literary magazine's typography. Absolutely avoid: purple/blue gradient meshes,
glassmorphism cards, emoji bullets, stock illustrations of people at laptops.

- Type: display serif for headlines (e.g. Fraunces or Source Serif 4),
  Inter for body/UI. Big, tight hero type (clamp ~44–72px), generous
  line-height on body.
- Palette: warm paper background (#FAF7F2), ink text (#16150F), one accent —
  deep teal (#0F6B5C) for CTAs/links, plus a soft highlight (#F2E8D8) for
  section bands. Dark footer in ink.
- Layout: max-w ~1100px, lots of air, 12-col grid; alternate paper/highlight
  section bands; phone-frame hero composition slightly rotated, subtle shadow.
- Motion: minimal — fade/translate on scroll-in, one tasteful hover lift on
  pricing cards. Nothing autoplaying.
- The approval-page phone mockup is the brand image; reuse its motif in the
  OG image.
- App UI (inside /app) keeps the existing minimal style — only token-level
  consistency fixes from D5.1. Do not restyle the app to match the landing.
