# Release Notes — Mood Ratings Plugin (`anp-35-mood-ratings`)

## v0.0.16 (2026-12-10)

🚀 Hardened both mood reports end to end: consent now fails closed, long windows write reliably, navigation failures are reported honestly, and every per-rating observation is paired to its exact source entry.

🎬 Video walkthrough: https://youtu.be/F-4vfo9sGeA · 📦 Install: https://www.amplenote.com/plugins/v7Xbc4NRfu2FerMmqMYNjPXa

### 🚀 New Features

- **Index-paired per-rating reviews** — each observation now carries its source rating's index, so the dated list is assembled from your data in the right order even if the model returns items out of order.
- **Scaled output budget** — per-rating reviews raise their token budget with the number of entries (capped at 8,192) so long windows no longer truncate mid-list.
- **Validated model selection** — an unexpected model id from the picker now falls back to the recommended default instead of reaching the API.

### ⚡ Improvements

- **Shared report writer** — both flows now use one create → insert → rollback path (`saveReportNote`), with identical failure messages and the "Saving…" status cleared before alerts.
- **Bounded window** — ratings are fetched with `getMoodRatings(from, to)` (`to` = now), and day input is clamped to 3,650 days.
- **Navigation result honored** — `app.navigate` resolving `false` is now reported as "saved, but could not be opened" instead of a completed run.
- **Host-pinned redirects** — Gemini responses are accepted only over HTTPS *and* only from the Gemini host; requests also send `Accept: application/json`.

### 🐛 Bug Fixes

- **Consent fails closed** — only recognized truthy checkbox values count as consent; unknown host shapes and empty prompt results can no longer be misread as agreement to share data.
- **Markdown block injection closed** — model text starting with `-`, `+`, `=`, or `1.`/`1)` is neutralized, and a literal backslash is escaped exactly once instead of four times.
- **Length caps enforced** — truncation now respects the cap in UTF-16 units (astral text could previously return ~2× the cap), without splitting surrogate pairs.
- **Oversized notes write successfully** — content over ~90k characters is appended in chunks under Amplenote's 100k-per-call insert limit, byte-for-byte identical.
- **Mode-aware required output** — per-rating mode now requires per-rating observations (not just a summary).
- **Clearer Gemini errors** — an unreadable success body is reported distinctly from an empty answer, retry exhaustion preserves the last real error, and non-positive attempt counts are coerced safely.

### 📚 Documentation

- **`ds.md` audit record** — full B1–B12/S1–S3/Q1–Q8 resolution log with re-verification and fix-pass addenda; V1 (live model-catalog check) recorded as attempted and blocked on a maintainer API key.
- **README safeguards** — bounded window, chunked writes, fail-closed consent, model validation, scaled budgets, and the `BLOCK_LOW_AND_ABOVE` safety trade-off are now stated for users.
- **Architecture/design/security docs refreshed** — CODE_DOCUMENTATION diagram and specs, DESIGN_PHILOSOPHY rationale, and SECURITY Audit #4 (including corrected line citations) all match the shipped code.

### 🏗️ Infrastructure & Maintenance

- **Tests: 172 → 206** across 11 suites, with named regression tests for every fix above; checked-in `.log`/`.md`/`.txt` reports regenerated.
- **Per-plugin `package.json`** — `npm test` and `npm run build` now work from the plugin folder.
- **`LICENSE` added** — GNU GPLv3 text backing the license declared in `package.json`.
- **Bundle rebuilt** — `build/mood-ratings.compiled.js` (34,616 bytes), byte-identical on rebuild; ESLint and Prettier (width 120) clean.
