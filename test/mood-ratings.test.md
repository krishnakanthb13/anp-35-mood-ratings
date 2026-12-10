# Test Report — Mood Ratings (anp-35-mood-ratings)

| Metric              | Result                        |
| :------------------ | :---------------------------- |
| Total test suites   | 11 ✅                         |
| Total tests         | 206                           |
| Passed              | 206 ✅                        |
| Failed              | 0 ❌                          |
| Skipped             | 0 ⚠️                          |
| Confidence Score    | 9/10                          |
| Regression Coverage | Yes                           |

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js "anp-35-mood-ratings/test" --verbose` — 11/11 suites, 206/206 tests passing, exit 0. Raw output in `mood-ratings.test.log`; plaintext summary in `mood-ratings.test.txt`.

## Suite Breakdown

| Suite                    | Tests | Covers                                                                                                                                 |
| :----------------------- | ----: | :------------------------------------------------------------------------------------------------------------------------------------- |
| `mood-ratings.test.js`   |     4 | Entry shape (`Report`/`AI Report` only), flow wiring, plain report e2e, consent gate at entry point                                     |
| `aiMoodReview.test.js`   |    23 | Prompt shape (5 inputs incl. Review style dropdown), missing key, cancel/throw, **consent gate + fail-closed parsing**, payload minimization, simple/comprehensive/per-rating paths, empty window, Gemini failure, orphan cleanup, navigation failure/rejection, model validation, token scaling, bounded window |
| `moodReport.test.js`     |    13 | Happy path (sorted JSON, title/tag/navigate), bounded window, primitive answers, invalid-days fallback, silent cancel, empty window, fetch/creation/insertion/navigation errors, status-clear-before-alert ordering |
| `gemini.test.js`         |    41 | `GeminiError`, `parseRetryAfter`, retry predicates, `extractText`, `describeError`, request shape (schema/header/safety/Accept), timeout/abort, network/HTTP/blocked/malformed-body errors, host-pinned redirects, model fallback chain, structured normalization + index preservation + caps |
| `amplenote.test.js`      |    27 | `getApiKey`/`requireApiKey`, delegation, `alertFailure` sanitization, `setStatus` safety, uuid validation, `from`/`to` forwarding, navigation `false` → failure, chunked inserts (100k limit), surrogate-safe chunking |
| `security.test.js`       |    24 | `sanitizeInline` (collapse, strip, UTF-16 cap, surrogate safety), `trimText`, `escapeMarkdownInline` (block starters, single backslash), HTTPS URL/response guards + host pinning |
| `constants.test.js`      |    17 | Catalog legacy filtering, fallback chain validity, `normalizeModel`, `REVIEW_MODE_OPTIONS` + `normalizeReviewMode`, prompt builder per mode, schema↔fields consistency incl. `index` |
| `markdown.test.js`       |    20 | Plain report format, all four review modes, fallbacks, index-based per-rating pairing, injection escaping, footer provenance |
| `moodRatings.test.js`    |    12 | Descending sort (non-mutating), UTC timestamp formatting, AI payload shape (no uuid/raw timestamp leakage)                            |
| `coerce.test.js`         |    19 | `toBoolean` token matrix (fail-closed), prompt-result normalization shapes incl. empty cancellation, days parsing + upper clamp       |
| `datetime.test.js`       |     6 | Stamp padding, report titles, lookback-window math, current timestamp                                                                  |

## Regression Verification

Specific past fixes locked in by named regression tests:

- **Security fix (consent + minimization):** unchecked consent aborts before `getMoodRatings` is even called and before any fetch; note text is `""` in the payload by default and present only on opt-in; footer records the choice.
- **Fail-closed consent:** an unrecognized string/object checkbox value is **not** treated as checked; empty arrays/objects are treated as cancellation.
- **safeTimeoutMs (refactor #1):** `timeoutMs: 0` no longer aborts instantly — the validated timeout is used for the abort timer.
- **Upstream error sanitization:** newlines collapsed and messages capped at 300 chars in both `describeError` and `alertFailure` paths.
- **HTTPS + host pinning:** a redirect ending on `http:` or on a non-Gemini host is rejected even on an otherwise-successful response.
- **Model-output caps:** summary/trends/per-rating fields single-line collapsed and capped (1200/300/500); fenced JSON tolerated.
- **Markdown containment:** leading `-`, `+`, `=`, `1.`, and thematic markers are escaped; a literal backslash is escaped exactly once; astral truncation obeys the UTF-16 cap.
- **Surrogate-safe truncation/chunking:** `sanitizeInline` never splits an emoji; `splitContentChunks` never splits a surrogate pair.
- **uuid validation:** insert/delete/open throw on empty/non-string uuids without calling the API.
- **Navigation result:** `app.navigate` resolving `false` is reported as "saved, but could not be opened", not as a completed run.
- **Oversized notes:** content over the chunk size is appended in multiple host calls that concatenate exactly.
- **Model validation:** an unrecognized model id falls back to the default before the request URL is built.
- **Mode-aware required field:** per-rating mode fails when observations are absent even if a summary exists.
- **Index-based pairing:** observations are paired by their reported index and ordered by it.
- **Bounded window:** `getMoodRatings(from, to)` receives a `to` bound; day input is clamped to 3,650.
- **NaN-safe days:** blank/non-numeric day input falls back to 10 instead of poisoning timestamp math.
- **Non-string API-key settings:** numeric/object setting values yield `""` instead of a TypeError.

## Confidence Rationale (9/10)

All four test types (happy path, edge cases, error handling, regression) are covered across every source module, with `app.*` and `fetch` fully mocked — no test touches the network. One point withheld because coverage is necessarily indirect in two places: the `api/index.js` barrel is exercised only through feature imports (no direct barrel suite), and `generateContent`'s body-read timeout race is covered via the request-abort path rather than a stalled-body mock.

## Notes

- This pass implements the external code audit (`ds.md`) and adds the corresponding regression tests; production behavior is unchanged for happy paths.
- `anp-35-mood-ratings` now ships a local `package.json` so `npm test` / `npm run build` work per folder, matching `anp-30-quotes`.
- **Commit the `test/` files** — they are the source of truth for verification before bundling.
