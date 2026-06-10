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
