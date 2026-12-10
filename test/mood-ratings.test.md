# Test Report — Mood Ratings (anp-35-mood-ratings)

| Metric              | Result                        |
| :------------------ | :---------------------------- |
| Total test suites   | 11 ✅                         |
| Total tests         | 172                           |
| Passed              | 172 ✅                        |
| Failed              | 0 ❌                          |
| Skipped             | 0 ⚠️                          |
| Confidence Score    | 9/10                          |
| Regression Coverage | Yes                           |

Run: `node --experimental-vm-modules node_modules/jest/bin/jest.js "anp-35-mood-ratings/test" --verbose` — 11/11 suites, 172/172 tests passing, exit 0, 4.8s. Raw output in `mood-ratings.test.log`; plaintext summary in `mood-ratings.test.txt`.

## Suite Breakdown

| Suite                    | Tests | Covers                                                                                                                                 |
| :----------------------- | ----: | :------------------------------------------------------------------------------------------------------------------------------------- |
| `mood-ratings.test.js`   |     4 | Entry shape (`Report`/`AI Report` only), flow wiring, plain report e2e, consent gate at entry point                                 |
| `aiMoodReview.test.js`   |    16 | Prompt shape (5 inputs incl. Review style dropdown), missing key, cancel/throw, **consent gate**, payload minimization, simple/comprehensive happy paths, empty window, Gemini failure, orphan cleanup, navigation failure |
| `moodReport.test.js`     |    10 | Happy path (sorted JSON, title/tag/navigate), primitive answers, invalid-days fallback, silent cancel, empty window, fetch/creation/insertion/navigation errors |
| `gemini.test.js`         |    36 | `GeminiError`, `parseRetryAfter`, retry predicates, `extractText`, `describeError`, request shape (schema/header/safety), timeout/abort, network/HTTP/blocked errors, model fallback chain, structured normalization + caps |
| `amplenote.test.js`      |    21 | `getApiKey`/`requireApiKey`, delegation, `alertFailure` sanitization, `setStatus` safety, uuid validation on insert/delete/open       |
| `security.test.js`       |    20 | `sanitizeInline` (collapse, strip, truncate, surrogate safety), `trimText`, `escapeMarkdownInline`, HTTPS URL/response guards          |
| `constants.test.js`      |    15 | Catalog legacy filtering, fallback chain validity, `REVIEW_MODE_OPTIONS` + `normalizeReviewMode`, prompt builder per mode, schema↔fields consistency   |
| `markdown.test.js`       |    16 | Plain report format, all four review modes, fallbacks, per-rating pairing, injection escaping, footer provenance                      |
| `moodRatings.test.js`    |    12 | Descending sort (non-mutating), UTC timestamp formatting, AI payload shape (no uuid/raw timestamp leakage)                            |
| `coerce.test.js`         |    17 | `toBoolean` token matrix, prompt-result normalization shapes, `parseNumberOfDays` fallback/clamping                                  |
| `datetime.test.js`       |     5 | Stamp padding, report titles, lookback-window math                                                                                   |

## Regression Verification

Specific past fixes locked in by named regression tests:

- **Security fix (consent + minimization):** unchecked consent aborts before `getMoodRatings` is even called and before any fetch; note text is `""` in the payload by default and present only on opt-in; footer records the choice.
- **safeTimeoutMs (refactor #1):** `timeoutMs: 0` no longer aborts instantly — the validated timeout is used for the abort timer.
- **Upstream error sanitization:** newlines collapsed and messages capped at 300 chars in both `describeError` and `alertFailure` paths.
- **HTTPS downgrade:** a redirect ending on `http:` is rejected even on an otherwise-successful response.
- **Model-output caps:** summary/trends/per-rating fields single-line collapsed and capped (1200/300/500); fenced JSON tolerated.
- **Surrogate-safe truncation:** `sanitizeInline` never splits an emoji when capping.
- **uuid validation:** insert/delete/open throw on empty/non-string uuids without calling the API.
- **NaN-safe days:** blank/non-numeric day input falls back to 10 instead of poisoning timestamp math.
- **Non-string API-key settings:** numeric/object setting values yield `""` instead of a TypeError.

## Confidence Rationale (9/10)

All four test types (happy path, edge cases, error handling, regression) are covered across every source module, with `app.*` and `fetch` fully mocked — no test touches the network. One point withheld because coverage is necessarily indirect in two places: the `api/index.js` barrel is exercised only through feature imports (no direct barrel suite), and `generateContent`'s body-read timeout race is covered via the request-abort path rather than a stalled-body mock.

## Notes

- No source bugs were found; no production code was changed by this pass.
- `scaffold_tests` (referenced alongside `anp-test`) was read and followed where compatible: Happy/Edge/Error section structure and mock-factory patterns.
- **Commit the `test/` files** — they are the source of truth for verification before bundling (Phase 2 gate).
