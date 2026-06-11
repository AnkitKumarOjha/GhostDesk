# BLOCKERS.md — problems needing human attention

## `npm run eval` full green run blocked by Gemini daily quota (B12, 2026-06-11)

The eval harness is built and working — it found and led to fixing three real
bugs (see DECISIONS.md: fallback model json_schema support, reasoning-token
starvation, output-cap sizing). Verified so far:

- EXTRACTOR eval: PASSED on Gemini (schema-valid, verbatim quotes, quiz merge).
- 1 brief: PASSED end-to-end on Gemini (~18s).
- 3 of 5 briefs: PASSED even on the Groq fallback path.

Blocked: the `GEMINI_API_KEY` in `.env` has a restricted free quota of
**20 requests/day** for gemini-2.5-flash (standard free tier is 250/day), and
repeated eval runs spent it. Remaining failures were fallback-path length
adherence (a tighter length prompt has since landed) and one transient Groq
JSON-validation error.

What the human should do (this is also HUMAN GATE B item 4):
1. Re-run `npm run eval` on a day with fresh quota — or use a key from a
   project on the standard free tier.
2. Note: each full run costs ~14–16 model calls; don't run it back-to-back.

Also FYI: `.env` had the Gemini API key pasted into AI_MODEL_DRAFT /
AI_MODEL_CRITIQUE / AI_MODEL_EXTRACT; I reset those three to
`gemini-2.5-flash` (the key itself was left untouched).
