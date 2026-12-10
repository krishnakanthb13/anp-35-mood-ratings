# Mood Ratings Plugin

Amplenote plugin (`anp-35-mood-ratings`) with two actions: a plain mood-ratings report and an AI mood review, both written to timestamped notes under `-reports/-mood-ratings`.

> **Report** needs no key and no network — it is your raw ratings as JSON. **AI Report** sends a compact ratings payload to Gemini (only with your explicit per-run consent) and returns structured fields that the plugin itself renders, so the note layout is identical across every model.
>
> 📄 **Technical details**: [CODE_DOCUMENTATION.md](CODE_DOCUMENTATION.md) · **Design rationale**: [DESIGN_PHILOSOPHY.md](DESIGN_PHILOSOPHY.md) · **Security audit**: [SECURITY.md](SECURITY.md) · **Code audit**: [ds.md](ds.md) · **Video walkthrough**: [YouTube](https://youtu.be/F-4vfo9sGeA) · **Tests**: [test/mood-ratings.test.md](test/mood-ratings.test.md)

| Command | Type | What it does |
| :--- | :--- | :--- |
| **Report** | `appOption` | Asks for a number of days, fetches `app.getMoodRatings` for that window, and writes the ratings (newest first) as a JSON code block into a new `MR_Report_YYMMDD_HHMMSS` note. |
| **AI Report** | `appOption` | Asks for a model, days window, report style, and sharing consent; sends the ratings to Gemini as structured data and writes the review into a new `MR_AI_Review_YYMMDD_HHMMSS` note with a provenance footer. |

Plain report output:

````markdown
- Mood Ratings for the Last **10 Days**:

```
[
 {
  "timestamp": 1735776000,
  "rating": 2,
  "note": "great",
  "uuid": "…"
 }
]
```
````

## Settings

| Setting | Required | Description |
| :--- | :--- | :--- |
| `Gemini API Key` | Only for **AI Report** | Google AI Studio key ([get one](https://aistudio.google.com/app/apikey)). **Report** never needs it. |

## Install

Install from the [Amplenote Plugin Marketplace](https://www.amplenote.com/plugins/v7Xbc4NRfu2FerMmqMYNjPXa), or install manually:

1. Create a note named **Mood Ratings Plugin**.
2. Add a metadata table at the top of the note:

   | Field | Value |
   | :--- | :--- |
   | `name` | Mood Ratings |
   | `description` | Mood ratings report and AI review |
   | `setting` | Gemini API Key |

3. Add a single JavaScript code block (type `javascript`) and paste [`build/mood-ratings.compiled.js`](build/mood-ratings.compiled.js) into it.
4. Enable the plugin under **Account Settings → Plugins**, then find **Report** / **AI Report** via Quick Search.

## Usage — How the prompts work

**Report** asks one question — `Number of Days Prior too?` (default 10). Blank or non-numeric answers fall back to 10 rather than producing an invalid date window. Cancelling is silent. An empty window still writes a report containing `[]`.

**AI Report** asks, in order:

1. **Gemini Model variants** — dropdown (see models below).
2. **Number of Days Prior too?** — same window logic as Report.
3. **Review style** — dropdown, pick exactly one output shape (see table below).
4. **I agree to send my mood ratings to Google Gemini (required)** — consent checkbox, unchecked by default. Without it the run aborts before fetching anything.
5. **Also include my mood note text (personal — gives the AI more context)** — unchecked by default. Without it, only `rating` + `date` are sent; note strings are sent as `""`.

| Review style option | Output |
| :--- | :--- |
| Per-rating list — one brief note per mood entry (default) | A one-sentence overview, then one observation per rating paired back to its date/rating/note by the model-reported index (falling back to response order) |
| Comprehensive report — summary, trends & takeaways | **Summary**, **Trends**, and **Takeaways** sections |
| Short paragraph — quick overall summary | A single brief summary paragraph |
| Detailed paragraph — key trends & takeaways in one paragraph | A single paragraph carrying the full analysis in brief |

If the window contains no ratings, AI Report alerts `No mood ratings found in the last N days` and sends nothing.

## Structured output

AI Report uses Gemini's native structured output (`responseMimeType: "application/json"` plus a `responseSchema`), so the model returns fields rather than prose we would have to parse:

```json
{
  "summary": "…",
  "trends": ["…"],
  "takeaways": ["…"],
  "perRating": [{ "index": 0, "observation": "…" }]
}
```

One schema serves all four review styles: the prompt tells the model which fields to fill (and which to leave empty), and the plugin renders only the relevant sections. The note layout is rendered by `renderAiReview()` rather than by the model, so it is identical across models and runs. For example, comprehensive mode renders:

```markdown
### Summary

A steadier week overall.

### Trends

- Mornings were better.
- Evenings dipped.

### Takeaways

- Protect sleep.
```

The generated note ends with a provenance footer recording exactly what was sent (`> Mood Ratings: [{…}].`), when, the data range, the review style, whether note text was included, and the model actually used (including fallback annotation).

Data sent to the model is the compact projection `{rating, note, date}` per entry — uuids and raw unix timestamps stay on the device, dates are sent as readable `YYYY-MM-DD HH:MM` (UTC), and included notes are sanitized to a single line and capped at 500 characters. The payload is wrapped in `<mood_ratings>` tags with an instruction to treat it strictly as data.

## Reliability: retry and model fallback

Models occasionally return **HTTP 503** ("high demand"). AI Report handles this instead of failing outright:

```
gemini-3.1-flash-lite  ──attempt 1──✗ 503──▶ wait 800ms
                       ──attempt 2──✗ 503──▶ fall through
gemini-3.5-flash-lite  ──attempt 1──✓  ──▶ success
```

- Retries only transient failures: `429`, `500`, `502`, `503`, `504`, and network errors, honoring `Retry-After` (capped at 15s).
- Hard failures (bad API key, safety block) abort immediately — no pointless retries. `404` / model-not-found advances straight to the next model.
- Both backups are **Flash Lite** models, which carry the highest free-tier quota (15 RPM / 500 RPD).
- A 45s per-request timeout and a 90s overall deadline bound every run; if every model is exhausted the error names the models tried.
- Your dropdown choice is tried first, then the Flash Lite backups.

Additional safeguards:

- **Bounded window.** `app.getMoodRatings(from, to)` is called with `to = now`, and the day count is clamped to 3,650 so absurd input cannot create an unbounded payload.
- **Chunked writes.** Notes longer than ~90k characters are appended in chunks below Amplenote's 100k-per-call insert limit; the concatenated content is unchanged.
- **Navigation result honored.** `app.navigate` signals rejection by resolving `false`; that is reported as "saved, but could not be opened", never as a completed run.
- **Consent fails closed.** Only recognized truthy values count as checked, so an unexpected host response can never silently send data.
- **Validated model selection.** An unrecognized model id falls back to the recommended default instead of being sent to the API.
- **Scaled output budget.** Per-rating reviews raise the token budget with the number of entries (capped at 8,192) so long windows do not truncate.
- **Safety filtering trade-off.** Every request uses Gemini safety settings at `BLOCK_LOW_AND_ABOVE`. That can block a review of mood notes that mention self-harm — arguably where a review matters most — but the setting is left unchanged as the safety-appropriate default; the plain **Report** flow is unaffected either way.

## Gemini models

Model IDs below are the real API values, with the free-tier limits from the original `models.md`. Models marked **Legacy** are retired or scheduled for shutdown — they stay documented here but are **hidden from the in-plugin picker**, since selecting one would only fail at request time.

| Model | API model ID | Free tier | Status |
| :--- | :--- | :--- | :--- |
| Gemini 3.1 Flash Lite | `gemini-3.1-flash-lite` | 15 RPM / 500 RPD | GA — default |
| Gemini 3.5 Flash Lite | `gemini-3.5-flash-lite` | 15 RPM / 500 RPD | GA |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | 5 RPM / 20 RPD | GA — newest |
| Gemini 3.8 Flash | `gemini-3.8-flash` | 5 RPM / 20 RPD | GA |
| Gemini 3 Flash | `gemini-3-flash-preview` | 5 RPM / 20 RPD | Preview |
| Gemini 3.6 Flash | `gemini-3.6-flash` | 5 RPM / 20 RPD | Legacy — shutdown Jan 28, 2027 |
| Gemini 2.5 Flash Lite | `gemini-2.5-flash-lite` | 10 RPM / 20 RPD | Legacy — retired |

## Technical details — Structure

```
anp-35-mood-ratings/
├── mood-ratings.js            # Entry: 2 appOption actions (Report, AI Report)
├── lib/
│   ├── constants.js           # Settings key, tag, model catalog, prompts, JSON schema, selection validators
│   ├── api/
│   │   ├── index.js           # Barrel
│   │   ├── amplenote.js       # app.* wrappers (incl. getMoodRatings), API-key guard, alertFailure
│   │   └── gemini.js          # Gemini REST client: structured output, retry + Flash Lite fallback
│   ├── utils/
│   │   ├── security.js        # sanitizeInline, escapeMarkdownInline, HTTPS guards
│   │   ├── coerce.js          # Prompt-result normalization, toBoolean, days parsing
│   │   ├── datetime.js        # Timestamp stamps, report titles, lookback math
│   │   ├── moodRatings.js     # Sorting, payload shaping, timestamp formatting
│   │   └── markdown.js        # Plain report, AI review rendering, provenance footer
│   └── features/
│       ├── moodReport.js      # Report flow (plain JSON note)
│       ├── aiMoodReview.js    # AI Report flow (consent gate → Gemini → review note)
│       └── reportNote.js      # Shared create → insert → rollback note writer
├── package.json               # Per-plugin test/build scripts
├── LICENSE                    # GNU GPLv3 (matches package.json)
├── test/                      # 206 Jest tests (11 suites)
└── build/
    └── mood-ratings.compiled.js  # Production IIFE bundle (34,616 bytes)
```

## Development

```bash
node esbuild.js 35                                                        # Rebuild the bundle
$env:NODE_OPTIONS="--experimental-vm-modules"; node node_modules/jest/bin/jest.js "anp-35-mood-ratings/test" --verbose   # Run tests
```

From this folder, `npm test` and `npm run build` wrap the same commands via `package.json`.

206 tests across 11 suites, 100% pass rate. Reports are checked in alongside the tests:

| File | Contents |
| :--- | :--- |
| [`test/mood-ratings.test.md`](test/mood-ratings.test.md) | Rich report: metrics, suite breakdown, regression notes |
| [`test/mood-ratings.test.txt`](test/mood-ratings.test.txt) | Plaintext equivalent |
| [`test/mood-ratings.test.log`](test/mood-ratings.test.log) | Raw Jest `--verbose` output |

Formatting note: the repo-root `.gitignore` contains `/anp-*/`, which makes Prettier silently skip plugin files. Format this plugin explicitly, scoped to the entry + `lib/`:

```bash
node node_modules/prettier/bin/prettier.cjs --ignore-path <empty-ignore-file> --print-width 120 --write "anp-35-mood-ratings/mood-ratings.js" "anp-35-mood-ratings/lib/**/*.js"
```
