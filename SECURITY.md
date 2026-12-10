# Security Audit — Mood Ratings (anp-35-mood-ratings)

**Date**: 2026-12-10 **Auditor**: Agent **Scope**: `mood-ratings.js`, `lib/**/*.js`, `build/mood-ratings.compiled.js`

## Summary

| Severity     | Audit #1 | Audit #2 | Audit #3 (current) |
| ------------ | -------- | -------- | ------------------ |
| 🔴 Critical  | 0        | 0        | 0                  |
| 🟡 Warning   | 1        | 0 (resolved) | 0 (resolved)   |
| 🟢 Passed    | 14       | 14       | 14                 |

No Critical findings in any pass. The single Warning from Audit #1 (third-party data sharing to Gemini) was resolved in Audit #2 with an explicit per-run consent gate and data minimization. Audit #3 simplified the prompt wording around those same controls without changing their semantics. Earlier audits are preserved intact under their own headings.

## Audit #3 (2026-12-10) — Prompt simplification (security semantics unchanged)

### Changed

1. **AI Report prompt simplified; consent gate preserved** — the two style checkboxes (Comprehensive/Simple, whose combinations users found hard to distinguish) became one explicit **Review style** dropdown (`lib/features/aiMoodReview.js:58`; options in `REVIEW_MODE_OPTIONS`, `lib/constants.js`), and the sharing checkboxes were relabelled to state their consequences in the label ("I agree to send my mood ratings to Google Gemini (required)" and "Also include my mood note text (personal — gives the AI more context)", `lib/features/aiMoodReview.js:63`). No security semantics changed: both sharing checkboxes remain unchecked by default, unchecked consent still aborts before any ratings are fetched (`lib/features/aiMoodReview.js:106`), note text is still sent only on opt-in (`lib/utils/moodRatings.js:48`), and the footer now records `> Review Style: <mode>.` alongside the note-text choice (`lib/utils/markdown.js:138`). The Audit #2 resolution stands unchanged; this pass only makes the same controls legible enough that users actually engage with them — a consent gate users misread is not a consent gate.

### Verification (Audit #3)

- Updated prompt-shape, consent-gate, payload-minimization, and footer tests pass; full suite 172/172 (was 169).
- ESLint and Prettier (width 120) clean. Bundle rebuilt successfully (31,784 bytes).

## Audit #2 (2026-12-10) — Warning fix: explicit consent + data minimization

### Resolved

1. **Mood notes sent to a third-party AI provider** — resolved. The AI Report prompt now carries two unchecked-by-default checkboxes (`lib/features/aiMoodReview.js:57`): "Send my mood ratings to Google Gemini (required)." and "Include mood note text in what is sent to Gemini." If consent is not checked, the flow aborts with an alert before fetching any ratings, so nothing is sent anywhere (`lib/features/aiMoodReview.js:104`). Note text is included in the payload only on explicit opt-in: `toAiPayload(ratings, includeNotes = false)` sends empty note strings by default (`lib/utils/moodRatings.js:48`), so by default only rating + date leave the device. The generated note's footer records `> Include Mood Note Text: true|false.` alongside the exact payload that was sent (`lib/utils/markdown.js:144`), keeping the sharing auditable. The `AI_DISCLAIMER` disclosure text is unchanged and still shown. Residual: a user who checks both boxes explicitly consents per-run to sharing note text — that is the intended function, now gated rather than implicit.

### Verification (Audit #2)

- Fake-app integration smoke: with consent unchecked, the prompt shows all 6 inputs, the flow alerts "Operation cancelled. Your mood ratings were not sent to Gemini.", and `getMoodRatings` is never called (the Gemini call is unreachable).
- Payload checks: default payload carries `note: ""`; opt-in payload carries the sanitized note text; footer line present.
- ESLint and Prettier (width 120) clean. Bundle rebuilt successfully (31,776 bytes).

## Audit #1 (2026-12-10) — Initial sweep

### 🔴 Critical

None.

### 🟡 Warning — resolved in Audit #2

1. **Mood notes are sent to a third-party AI provider (Google Gemini)** — `lib/features/aiMoodReview.js`, `lib/api/gemini.js:243`. The AI Report flow transmits the user's mood entries (rating, note text, date) to `generativelanguage.googleapis.com`. This is the intended, opt-in function of the flow and is disclosed before each run: the prompt shows `AI_DISCLAIMER` ("humans may review or read any shared content … in accordance with Gemini's policies", `lib/constants.js`) and the user must also configure their own API key in plugin settings. Only the compact `{rating, note, date}` projection is sent (`lib/utils/moodRatings.js`, `toAiPayload`), with notes sanitized and capped at `MOOD_NOTE_MAX_LENGTH` (500). Residual risk is inherent to any cloud-AI review feature and is accepted by running it; flagged here so the disclosure is auditable.

### 🟢 Passed

- **No hardcoded secrets.** Scanned all sources and the compiled bundle for `AIza`-style Google keys, `Bearer` tokens, long pure-alphanumeric credential literals (20+ chars), and `apiKey = "<literal>"` assignments — none found. The only matches for key-like patterns are the settings-key name (`SETTING_API_KEY = "Gemini API Key"`, `lib/constants.js:11`), variable names, and messages.
- **API key is settings-driven.** Read via `app?.settings?.[SETTING_API_KEY]` in `lib/api/amplenote.js:24`, coerced defensively for hand-editable settings; never embedded in source.
- **API key sent as a header, not a query param.** `lib/api/gemini.js:243` uses `x-goog-api-key`. A key in `?key=` would leak into logs, history, and referrers.
- **API key is never logged.** No `console.*` calls exist anywhere in the plugin, and no alert message interpolates `apiKey`.
- **No `eval()` / `new Function()` / dynamic loading.** Neither appears in source or bundle; no `import()` of variable specifiers and no `require()` at all. The former `https://esm.run/@google/generative-ai` dynamic import from the pre-modular code is gone; the whole module graph is static and bundled by esbuild.
- **No DOM sinks / no HTML generation.** No `innerHTML`, `document.write`, `outerHTML`, or `insertAdjacentHTML`. The plugin produces markdown and plain-text alerts only, so there is no XSS surface; CSP/Trusted Types are therefore not applicable.
- **URL injection contained.** The only interpolated URL segments are `model` (`lib/api/gemini.js:220`, `encodeURIComponent` over a fixed `GEMINI_MODELS` catalog, not free text) and the note `uuid` in `openNote` (`lib/api/amplenote.js:176`, `encodeURIComponent` plus non-empty-string validation mirroring `deleteNote`). Prompt text and mood notes reach the request body only, never the endpoint.
- **Prompt-injection containment.** Mood notes are free user text sent to the model: they are sanitized single-line and capped (`MOOD_NOTE_MAX_LENGTH`), wrapped in `<mood_ratings>` tags, and the prompt instructs the model to treat the tagged content strictly as data and ignore instructions inside it (`lib/constants.js:201`). Output is schema-constrained JSON regardless.
- **Model-output containment (two layers).** Structured fields are single-line collapsed and length-capped at parse time (`FIELD_MAX_LENGTHS`, `lib/api/gemini.js:400`; `sanitizeInline` in `normalizeField`), then every rendered value passes through `escapeMarkdownInline()` (`lib/utils/markdown.js`). Model text cannot inject headings, lists, code fences, or HTML into the generated note.
- **Upstream error text sanitized.** `describeError()` collapses and caps API/block-reason/finish-reason strings (`lib/api/gemini.js:115,116,182`), and the shared `alertFailure()` (`lib/api/amplenote.js`) sanitizes and caps any caught error before it reaches `app.alert` — no raw provider text is displayed.
- **HTTPS enforcement.** `assertHttpsUrl()` validates the request URL before `fetch` (`lib/api/gemini.js:221`, `lib/utils/security.js:90`), and `assertSecureResponseUrl()` verifies the final post-redirect URL is still `https:` (`lib/api/gemini.js:259`). The only runtime endpoints are the fixed Gemini base URL and `www.amplenote.com` navigation. Note the redirect guard pins the scheme, not the host; the endpoint host is a fixed constant, so this is hardening depth rather than a live exposure.
- **Bounded network calls.** Per-request timeout (45s, covering the body read), a 90s total retry deadline, at most 2 attempts per model, and `Retry-After` honored but capped at 15s (`lib/constants.js`, `lib/api/gemini.js`) — no unbounded hangs or retry loops.
- **Zero third-party runtime dependencies.** The plugin has no `package.json`; it relies solely on the host `app` API and `fetch`, and the esbuild bundle is standalone. Root `npm audit`: 19 moderate, 0 high, 0 critical — all in the root Jest toolchain, none shipped with or reachable from this plugin.
- **Plain report embeds the user's own data by design.** `renderPlainReport` writes the raw ratings JSON (including the user's own notes) into a code block in a new note in the same account. That is the report's purpose; unlike provider/model text, this trust boundary is the user's own data, and note markdown is not an HTML execution context.
