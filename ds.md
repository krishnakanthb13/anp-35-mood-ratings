# anp-35-mood-ratings — Code Audit & Resolution

**Scope:** `mood-ratings.js`, `lib/**/*.js`, `test/**/*.js`, `build/mood-ratings.compiled.js`, and the docs in this folder.
**Audit date:** 2026-12-10
**Status:** ✅ **All code, test, and documentation findings resolved** except V1 (model-catalog verification requires a live API key; see Remaining/Deferred).
**Production behavior:** unchanged for happy paths; the fixes harden edge cases, containment, and failure reporting.

## Verification (post-fix)

| Check | Result |
| :--- | :--- |
| Jest | **205/205 passing, 11/11 suites** (was 172; +33 regression tests) |
| Bundle | Rebuilt and byte-checked (`build/mood-ratings.compiled.js`, **34,592 bytes**) |
| Prettier | Clean at `--print-width 120` (entry + `lib/**` + edited tests) |
| ESLint | Clean |
| Docs | README, CODE_DOCUMENTATION, DESIGN_PHILOSOPHY, SECURITY (Audit #4), test reports updated |

## Resolution summary

| ID | Severity | Status | Fix | Regression test |
| :--- | :--- | :--- | :--- | :--- |
| B1 | 🟠 High | ✅ Fixed | `openNote` converts `app.navigate`'s `false` into a thrown error; features report "saved, but could not be opened" | `openNote — navigation result`, `reports navigation rejection…` (both flows) |
| B2 | 🟡 Medium | ✅ Fixed | `escapeMarkdownInline` escapes leading `-`, `+`, `=`, `1.`/`1)` block starters | `escapes leading block starters…`, `neutralizes a summary…` |
| B3 | 🟡 Medium | ✅ Fixed | Removed the redundant backslash replace; a literal backslash is escaped exactly once | `escapes a backslash exactly once…` |
| B4 | 🟡 Medium | ✅ Fixed | `toBoolean` fails closed; `normalizePromptResult` treats empty array/object as cancellation | `fails closed for unrecognized strings…`, `treats an empty array/object as cancellation…` |
| B5 | 🟡 Medium | ✅ Fixed | `insertNoteContent` chunks content over 90k into sequential `atEnd` appends (code-point safe) | `insertNoteContent — chunking (regression: 100k limit)` |
| B6 | 🟡 Medium | ✅ Fixed | `sanitizeInline` enforces the cap in UTF-16 units while iterating by code point | `never returns more UTF-16 units than the cap…` |
| B7 | 🔵 Low | ✅ Fixed | Required field is mode-aware (`perRating` for per-rating, else `summary`) | `requires per-rating observations…`, `accepts per-rating… empty summary` |
| B8 | 🔵 Low | ✅ Fixed | Schema carries `index`; normalizer preserves it; renderer pairs/sorts by it | `preserves a model-reported index…`, `pairs observations by their reported index…` |
| B9 | 🔵 Low | ✅ Fixed | Per-rating token budget scales with entry count (capped at 8,192) | `scales the output-token budget…` |
| B10 | 🔵 Low | ✅ Fixed | `normalizeModel` validates against the picker catalog, defaulting on unknown input | `normalizeModel — …`, `falls back to the default model…` |
| B11 | 🔵 Low | ✅ Fixed | `getMoodRatings(from, to)` with `to = now`; days clamped to 3,650 | `passes a bounded window…`, `clamps absurdly large windows…` |
| B12 | 🔵 Low | ✅ Fixed | Stale comment corrected; docs updated to match the code | Docs review |
| S1 | Security depth | ✅ Fixed | Redirects are pinned to `GEMINI_HOST` in addition to HTTPS | `rejects a redirect that left the Gemini host…` |
| S2 | Diagnosability | ✅ Fixed | Unreadable success body reported distinctly from an empty answer | `reports an unreadable success body distinctly…` |
| S3 | Wording | ✅ Fixed | Retry exhaustion preserves the last error and drops the blanket "overloaded" claim | `does not claim overload when…` |
| Q1 | Quality | ✅ Done | Shared `lib/features/reportNote.js` (`saveReportNote`) removes duplicated create/insert/rollback logic | Existing feature tests still pass |
| Q2 | Quality | ✅ Done | Added per-plugin `package.json` for `npm test` / `npm run build` parity | — |
| Q3 | Quality | ✅ Done (docs) | Tooling blind spot documented; explicit Prettier invocation remains required | — |
| Q4 | Quality | ✅ Done | `Accept: application/json` header added | `sends structured-output config…` |
| Q5 | Quality | ✅ Done | Rating label uses `Number.isFinite` (no `NaN` label) | `renders an unknown rating label…` |
| Q6 | Quality | ✅ Closed — by design (no change) | Footer intentionally keeps the exact payload as provenance (note-as-evidence principle); B5 chunking removes the failure mode a payload-hash alternative would have addressed | — |
| Q7 | Quality | ✅ Done | Non-positive `attempts` coerced to one | `treats a non-positive attempts value…` |
| Q8 | Quality | ✅ Documented | Safety trade-off noted in SECURITY/README; no code change | — |
| V1 | Verify | ⚠️ Deferred | Model catalog IDs cannot be verified offline; shared canonical with `anp-30-quotes` | — |

---

## What changed, by file

### `lib/api/amplenote.js`
- `getMoodRatings(app, from, to?)` forwards the optional upper bound.
- `insertNoteContent` chunks long content (`NOTE_CONTENT_CHUNK_SIZE` 90k) via exported `splitContentChunks`, which iterates by code point so surrogate pairs are never split; each host call stays under the 100k limit.
- `openNote` throws when `app.navigate` resolves `false`, routing the documented rejection into the existing "saved, but could not be opened" path.

### `lib/api/gemini.js`
- Redirects verified against `GEMINI_HOST` (not just HTTPS).
- `Accept: application/json` sent.
- A `200` with an unreadable body now raises "response body that was not valid JSON" instead of "empty response".
- `normalizeField` for `object[]` preserves the model-reported `index` with response-position fallback.
- `generateContentWithRetry` coerces non-positive `attempts` to 1 and the exhaustion message preserves the last error without the blanket overload claim.

### `lib/utils/security.js`
- `sanitizeInline` enforces `maxLength` in UTF-16 units (the unit it measures) while iterating by code point.
- `escapeMarkdownInline` escapes block starters (`-`, `+`, `=`, `1.`/`1)`) and no longer double-escapes backslashes.
- `assertSecureResponseUrl(response, expectedHost?)` can pin the final host.

### `lib/utils/coerce.js`
- `toBoolean` accepts only recognized truthy tokens (fail-closed), critical for the consent gate.
- `normalizePromptResult` treats empty arrays/objects as cancellation when inputs were expected.
- `parseNumberOfDays` clamps to `MAX_NUMBER_OF_DAYS` (3,650).

### `lib/utils/datetime.js`
- Added `currentTimestampSeconds(nowMs)` for the `to` bound.

### `lib/utils/markdown.js`
- Per-rating observations are paired by `index` (validated against the source list), falling back to response position, and sorted by resolved index.
- Rating labels use `Number.isFinite`.

### `lib/constants.js`
- Added `NOTE_CONTENT_CHUNK_SIZE`, `MAX_NUMBER_OF_DAYS`, `GEMINI_HOST`, `GEMINI_PER_RATING_TOKEN_ESTIMATE`, `GEMINI_MAX_OUTPUT_TOKENS_CEILING`.
- Added `normalizeModel`.
- Schema: `perRating` items now require `index` (integer) and `observation`; prompt asks for indexed objects.
- Corrected the stale "four checkbox combinations" comment.

### `lib/features/`
- New `reportNote.js` (`saveReportNote`) single-sources create → insert → rollback.
- `moodReport.js` / `aiMoodReview.js` use the helper, pass a bounded window, validate the model, make the required field mode-aware, and scale the per-rating token budget.

### Tests
- Added regression tests across `amplenote`, `security`, `coerce`, `constants`, `gemini`, `markdown`, `aiMoodReview`, `moodReport`, and `datetime` (172 → 205).

### Docs
- `README.md`: counts/size, index pairing, safeguards section, local `package.json`.
- `CODE_DOCUMENTATION.md`: bundle size, bounded window, chunking, host pinning, fail-closed consent, index schema, token scaling, shared helper.
- `DESIGN_PHILOSOPHY.md`: fail-closed consent, navigation-result handling, block-starter containment.
- `SECURITY.md`: Audit #4, corrected the earlier "cannot inject lists" overstatement, host pinning, 205 tests / 34,592 bytes.
- `test/mood-ratings.test.{md,txt,log}`: regenerated/updated.

---

## Remaining / deferred

### V1 ⚠️ Gemini model catalog IDs — requires live verification
- **Why deferred:** verification needs a real API key against `GET https://generativelanguage.googleapis.com/v1beta/models`; no key is available in this environment.
- **Current state:** the catalog is shared verbatim with `anp-30-quotes` (`gemini-3.1-flash-lite` default, `gemini-3.5-flash-lite` fallback). The fallback chain and `warrantsModelFallback` ensure an unknown id advances rather than aborting, but if **every** id is wrong AI Report cannot succeed.
- **Action for maintainer:** run a one-off `models.list` check, pin a confirmed-good default and first fallback, and record the verification date in README/CODE_DOCUMENTATION.
- **Attempted 2026-12-10 (fix pass):** no Gemini key exists in this environment (no `GEMINI_API_KEY`/`GOOGLE_API_KEY` env vars, no root `.env`), and an unauthenticated `GET /v1beta/models` returns HTTP 403 — so verification remains blocked on a maintainer-supplied key (e.g. the key from the plugin settings note in Amplenote). Nothing was guessed or changed.

### Q6 — provenance footer payload
- **Intentional (closed 2026-12-10, no code change):** the footer keeps the exact payload sent to the model so the note is auditable — this is the DESIGN_PHILOSOPHY §1.1 "note as evidence" principle, not an oversight. With B5 chunking, a large payload no longer breaks the write, so the count + range + hash alternative would trade away auditability to solve a problem that no longer exists. Revisit only if note size becomes an observed problem in practice.

### Q8 — safety settings vs. mood content
- `BLOCK_LOW_AND_ABOVE` may block reviews of mood notes mentioning self-harm (arguably where a review matters most). Left as-is (safety-appropriate); documented as a trade-off.

---

## Original audit detail (preserved)

### Bugs & integrity mismatches

- **B1 (High):** `openNote` ignored `app.navigate`'s documented `boolean`; `false` fell through to the completion alert.
- **B2 (Medium):** `escapeMarkdownInline` missed block starters; a model summary could render as a list/ordered list/rule, contradicting SECURITY.md.
- **B3 (Medium):** the dedicated backslash replace plus the character class escaped a literal backslash four times.
- **B4 (Medium):** consent parsing treated any unrecognized non-empty string/object as checked (fail-open).
- **B5 (Medium):** unbounded final markdown could exceed `insertNoteContent`'s 100k-per-call limit and abort both flows.
- **B6 (Medium):** `sanitizeInline` compared UTF-16 length but truncated by code points, returning up to ~2× the cap for astral text.
- **B7 (Low):** per-rating mode required `summary` instead of `perRating`.
- **B8 (Low):** positional observation pairing could silently misalign.
- **B9 (Low):** fixed 4,096-token budget could truncate long per-rating reviews.
- **B10 (Low):** the host-returned model id was not validated against the catalog.
- **B11 (Low):** the window had no upper bound and `getMoodRatings` was called without `to`.
- **B12 (Low):** stale comment and doc/code drift (including the "cannot inject lists" claim).

### Security notes
- **S1:** redirect guard pinned scheme but not host (fixed with `GEMINI_HOST`).
- **S2:** body-read failure misreported as empty response (fixed with a distinct malformed-body error).
- **S3:** retry-exhaustion wording implied every failure was overload (fixed).
- **S4:** no hardcoded secrets, no `eval`, no DOM sinks, key in header, HTTPS pre/post, prompt-injection tags, schema-constrained output — all verified good and retained.

### Test gaps (now covered)
Navigation-`false`, block starters, single-backslash escaping, UTF-16 cap, chunked inserts, fail-closed consent, empty cancellation, model validation, mode-aware required field, index pairing, token scaling, bounded window, and retry-message accuracy.

---

## Commands used for verification

```powershell
# Tests
$env:NODE_OPTIONS="--experimental-vm-modules"
node node_modules/jest/bin/jest.js "anp-35-mood-ratings/test" --verbose

# Bundle
node esbuild.js 35

# Format
node node_modules/prettier/bin/prettier.cjs --ignore-path <empty-file> --print-width 120 --check `
  "anp-35-mood-ratings/mood-ratings.js" "anp-35-mood-ratings/lib/**/*.js"

# Lint
node node_modules/eslint/bin/eslint.js "anp-35-mood-ratings/mood-ratings.js" `
  "anp-35-mood-ratings/lib/**/*.js" "anp-35-mood-ratings/test/*.test.js"
```

> Note: the repo-root `.gitignore` contains `/anp-*/`, so generic search/format tools skip plugin folders unless an explicit path (and, for Prettier, an explicit `--ignore-path`) is supplied.

---

## Independent re-verification (2026-12-10, `update_docs` pass)

Every claim above was re-checked against the working-tree diffs (`git diff` vs `v0.0.7`), not taken on trust:

- **Verification chain re-run:** Jest 205/205 (11 suites), ESLint clean, Prettier clean at width 120 over entry + `lib/**` + `test/*.test.js`, bundle rebuild byte-identical on re-run (34,592 bytes), and the new per-plugin `npm test` / `npm run build` both execute correctly (build targets plugin 35). Per-suite test counts in `test/mood-ratings.test.{md,txt}` sum to 205 and match the suites; the `.log` tail records 205 passed.
- **Code claims B1–B12, S1–S3, Q1–Q7 verified in diffs**, including the named regression tests existing in the suites. Q6 (footer payload) and V1 (model catalog needs a live key) remain deferred exactly as recorded.
- **Doc drift found and fixed in this pass** (B12 was not fully closed by the first docs pass):
  - `DESIGN_PHILOSOPHY.md` still described per-rating pairing as positional and the schema without `index` — corrected; added the 3,650-day clamp and `1)` to the block-starter list.
  - `CODE_DOCUMENTATION.md` architecture diagram still showed `app.getMoodRatings(from)` and a bare `createNote → insertNoteContent` write — now `(from, to)` via the shared, chunked `saveReportNote`.
  - `SECURITY.md` present-state "Passed" list cited stale lines after the edits (`gemini.js:243/220`, `amplenote.js:176`, `constants.js:201`) — updated to current lines (245/221/219/234). Historical Audit #1–#3 citations are preserved as as-of-date snapshots.
  - **Q8 was claimed as documented but was not** — the `BLOCK_LOW_AND_ABOVE` self-harm-review trade-off appeared in neither `SECURITY.md` nor `README.md`. It is now stated in both (README safeguards; SECURITY Audit #4 item 8), making the Q8 row accurate. `README.md` also now links this file.
- **Minor observation (not changed):** after the `saveReportNote` extraction, a write-failure alert now appears while the "Saving…" status is still shown (the caller clears it after the helper returns); previously the status was cleared before the alert. Cosmetic only, and all feature tests still pass.

---

## Fix pass for remaining items (2026-12-10)

The pending/deferred items above were worked through; everything doable without a live API key is now done:

- **Status ordering fixed:** `saveReportNote` (`lib/features/reportNote.js`) now clears the "Saving…" status (`setStatus(app, "")`) before its failure alert, restoring the pre-refactor ordering. Locked by a new regression test in `moodReport.test.js` ("clears the saving status before alerting on insert failure") using mock invocation order. Suite is now **206/206**; bundle rebuilt at **34,616 bytes**; all present-state counts/sizes in README, CODE_DOCUMENTATION, SECURITY (Audit #4), and the test reports updated, and the Jest `.log` regenerated.
- **LICENSE added:** `package.json` declared `GPL-3.0-or-later` but no license file existed in the plugin folder (or repo root). Added `LICENSE` (GNU GPLv3 text, header adjusted to this plugin, matching the `z docs/LICENSE` precedent) and listed it in the README structure tree.
- **V1 attempted, still blocked:** no key in env/`.env`; unauthenticated `models.list` returns HTTP 403 (see V1 section). Catalog unchanged; maintainer action stands.
- **Q6 closed by design:** payload-in-footer retained deliberately (see Q6 section); no code change. Q8 remains documented-only by design (see above).
