# Security Audit — Mood Ratings (anp-35-mood-ratings)

**Date**: 2026-12-10 **Auditor**: Agent **Scope**: `mood-ratings.js`, `lib/**/*.js`, `build/mood-ratings.compiled.js`

## Summary

| Severity     | Audit #1 | Audit #2 | Audit #3 | Audit #4 (current) |
| ------------ | -------- | -------- | -------- | ------------------ |
| 🔴 Critical  | 0        | 0        | 0        | 0                  |
| 🟡 Warning   | 1        | 0 (resolved) | 0 (resolved) | 0 (resolved)  |
| 🟢 Passed    | 14       | 14       | 14       | 15                 |

No Critical findings in any pass. The single Warning from Audit #1 (third-party data sharing to Gemini) was resolved in Audit #2 with an explicit per-run consent gate and data minimization. Audit #3 simplified the prompt wording around those same controls without changing their semantics. Audit #4 is the code-audit follow-up: it closes the gaps that the earlier control claims did not actually cover (fail-open consent parsing, unescaped block starters, an ignored navigation result, unbounded note size) and corrects the one overstated sentence below. Earlier audits are preserved intact under their own headings.

## Audit #4 (2026-12-10) — Hardening follow-up (code-audit findings resolved)

### Changed

1. **Navigation failures are honored.** `app.navigate` documents a `boolean` result; `openNote` (`lib/api/amplenote.js`) now converts `false` into a thrown error, so both features report "saved, but could not be opened" instead of claiming a completed run when the host rejected the URL.
2. **Block-level markdown injection closed.** `escapeMarkdownInline` (`lib/utils/security.js`) now neutralizes the leading block starters `-`, `+`, `=`, and `1.`/`1)` in addition to the existing escapes, and escapes a literal backslash exactly once (the previous double-escape produced four backslashes). This makes the "cannot inject a list" claim below true rather than aspirational.
3. **Consent fails closed.** `toBoolean` (`lib/utils/coerce.js`) accepts only recognized truthy tokens; unknown strings and objects no longer count as checked. `normalizePromptResult` also treats empty arrays/objects as cancellation when inputs were expected. A consent gate that guesses "yes" is not a consent gate.
4. **Unbounded note size handled.** `insertNoteContent` splits content over `NOTE_CONTENT_CHUNK_SIZE` (90k) into sequential `atEnd` appends, safely below `app.insertNoteContent`'s 100k-per-call limit, so a large window no longer aborts both flows. The window itself is bounded: `getMoodRatings(from, to)` now receives `to = now`, and `parseNumberOfDays` clamps to 3,650 days.
5. **Length caps are actually enforced.** `sanitizeInline` now truncates to `maxLength` in UTF-16 units (the unit it measures) while iterating by code point, so astral-heavy text can no longer return ~2× the cap.
6. **Per-rating output is correctly paired and budgeted.** The schema carries an `index` per observation; the normalizer preserves it (position fallback), and the renderer pairs/sorts by it. Per-rating mode now requires `perRating` (not `summary`), and the output-token budget scales with the entry count (capped at 8,192).
7. **Transport and model hardening.** Redirects are pinned to the Gemini host in addition to HTTPS; an unreadable success body is reported distinctly from an empty answer; the retry-exhaustion message no longer claims every failure was an overload; a non-positive `attempts` value is coerced to one; `Accept: application/json` is sent; and an unrecognized model id falls back to the default instead of reaching the request URL.
8. **Safety-settings trade-off documented (Q8).** Requests keep Gemini safety settings at `BLOCK_LOW_AND_ABOVE`, which may block reviews of mood notes mentioning self-harm. Left unchanged as the safety-appropriate default (the plain Report flow is unaffected) and now stated explicitly in the README safeguards so the trade-off is a documented decision, not a silent surprise. No code change.

### Verification (Audit #4)

- Full suite: **206/206 tests across 11 suites** (was 205 at Audit #4; +1 status-ordering regression from the follow-up fix pass), including named regressions for every item above.
- ESLint clean, Prettier clean at `--print-width 120`, bundle rebuilt in sync (`build/mood-ratings.compiled.js`, 34,616 bytes).
- No Critical or Warning findings introduced. Residual risk unchanged: a user who opts in per-run consents to sharing the selected data; note text remains opt-in-only and capped.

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
- **API key sent as a header, not a query param.** `lib/api/gemini.js:245` uses `x-goog-api-key`. A key in `?key=` would leak into logs, history, and referrers.
- **API key is never logged.** No `console.*` calls exist anywhere in the plugin, and no alert message interpolates `apiKey`.
- **No `eval()` / `new Function()` / dynamic loading.** Neither appears in source or bundle; no `import()` of variable specifiers and no `require()` at all. The former `https://esm.run/@google/generative-ai` dynamic import from the pre-modular code is gone; the whole module graph is static and bundled by esbuild.
- **No DOM sinks / no HTML generation.** No `innerHTML`, `document.write`, `outerHTML`, or `insertAdjacentHTML`. The plugin produces markdown and plain-text alerts only, so there is no XSS surface; CSP/Trusted Types are therefore not applicable.
- **URL injection contained.** The only interpolated URL segments are `model` (`lib/api/gemini.js:221`, `encodeURIComponent` over a fixed `GEMINI_MODELS` catalog, not free text) and the note `uuid` in `openNote` (`lib/api/amplenote.js:219`, `encodeURIComponent` plus non-empty-string validation mirroring `deleteNote`). Prompt text and mood notes reach the request body only, never the endpoint.
- **Prompt-injection containment.** Mood notes are free user text sent to the model: they are sanitized single-line and capped (`MOOD_NOTE_MAX_LENGTH`), wrapped in `<mood_ratings>` tags, and the prompt instructs the model to treat the tagged content strictly as data and ignore instructions inside it (`lib/constants.js:234`). Output is schema-constrained JSON regardless.
- **Model-output containment (two layers).** Structured fields are single-line collapsed and length-capped at parse time (`FIELD_MAX_LENGTHS`, `lib/api/gemini.js`; `sanitizeInline` in `normalizeField`), then every rendered value passes through `escapeMarkdownInline()` (`lib/utils/markdown.js`). Model text cannot inject headings, code fences, or HTML; Audit #4 extended the escape to line-leading list/thematic markers (`-`, `+`, `=`, `1.`), so the list case is now covered too (this bullet previously overstated it).
- **Upstream error text sanitized.** `describeError()` collapses and caps API/block-reason/finish-reason strings (`lib/api/gemini.js:115,116,182`), and the shared `alertFailure()` (`lib/api/amplenote.js`) sanitizes and caps any caught error before it reaches `app.alert` — no raw provider text is displayed.
- **HTTPS enforcement.** `assertHttpsUrl()` validates the request URL before `fetch` (`lib/api/gemini.js`, `lib/utils/security.js`), and `assertSecureResponseUrl(response, GEMINI_HOST)` verifies the final post-redirect URL is still `https:` **and** still on the Gemini host. The only runtime endpoints are the fixed Gemini base URL and `www.amplenote.com` navigation.
- **Bounded network calls.** Per-request timeout (45s, covering the body read), a 90s total retry deadline, at most 2 attempts per model, and `Retry-After` honored but capped at 15s (`lib/constants.js`, `lib/api/gemini.js`) — no unbounded hangs or retry loops.
- **Zero third-party runtime dependencies.** The plugin relies solely on the host `app` API and `fetch`; its local `package.json` defines only build/test scripts and dependencies are inherited from the repo root. The esbuild bundle is standalone. Root `npm audit`: 19 moderate, 0 high, 0 critical — all in the root Jest toolchain, none shipped with or reachable from this plugin.
- **Plain report embeds the user's own data by design.** `renderPlainReport` writes the raw ratings JSON (including the user's own notes) into a code block in a new note in the same account. That is the report's purpose; unlike provider/model text, this trust boundary is the user's own data, and note markdown is not an HTML execution context.
