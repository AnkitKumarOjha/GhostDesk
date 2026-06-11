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
- **RLS tests assert the migration contract** (every schema table has RLS
  enabled + policies, detailed checks on `clients`) rather than spinning up a
  live Postgres, which unit tests can't assume. App server code connects as
  table owner and enforces workspace scoping in queries; RLS locks down the
  PostgREST anon/authenticated surface. (A6)
