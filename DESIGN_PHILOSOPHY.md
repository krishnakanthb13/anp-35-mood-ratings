# Design Philosophy: Mood Ratings

## 1. Core Principles

### 1.1 The Plain Report Is the Record

The **Report** action does not interpret anything. It writes the ratings exactly as `app.getMoodRatings` returned them — newest first, full objects, JSON code block — because a record you cannot audit is an opinion. The AI review is allowed to interpret precisely because the verbatim record exists separately, in its own timestamped note, with no model in between.

The same instinct shapes the AI note's footer: it embeds the exact payload that was sent to the model. If a review surprises you, the evidence for what it was based on is in the note itself.

### 1.2 One Window, Two Lenses

Both actions ask the same question — *how many days back?* — with the same default (10), the same prompt label, and the same newest-first ordering. That symmetry is deliberate: the plain report and the AI review of "the last 10 days" describe the same dataset through two lenses, so they can be compared line by line instead of argued about.

Invalid day input falls back to 10 in both flows rather than erroring. A typo in a number field should degrade to the default view, not to a `NaN` date window and a silent failure. Absurdly large input is clamped to 3,650 days instead of widening the window without bound.

### 1.3 The Model Should Not Own the Layout

The original AI fragment asked Gemini for free-form markdown, with four different prompt paragraphs for the four checkbox combinations. Whatever came back was pasted into the note. That made the layout model-dependent — and this plugin intentionally falls back across a chain of models on failure, so the same request could produce differently-shaped notes run to run.

The current design inverts the responsibility. The model returns **fields** — `summary`, `trends`, `takeaways`, `perRating[]` of `{index, observation}` — and the plugin renders every character of the note:

- Output is byte-identical no matter which model answered or how many retries fired.
- The four output shapes are one explicit dropdown choice (Review style) driving a per-mode prompt instruction (which fields to fill) plus a renderer decision (which sections to show) — replacing two checkboxes whose combinations users had to decode, on top of the four leaky prompt variants before them.
- `perRating` is a genuine array of observations, each carrying the source rating's `index`; the renderer pairs and orders by that index (falling back to response position), so the dated list is assembled from our data, not the model's formatting or return order.

The prompt forbids markdown inside any field — and the plugin enforces it: every field is collapsed to a single line and capped before rendering. The hierarchy always comes from us.

### 1.4 Consent Before Sharing

A security audit flagged the obvious: mood notes are personal, and the AI flow sends them to a third-party provider. A disclaimer paragraph in the prompt — the original mitigation — is passive text. It informs, but it does not ask.

So sharing became an explicit, per-run decision with two gates, both unchecked by default:

- **Consent to send at all.** Unchecked means the flow aborts *before fetching any ratings* — there is nothing to leak because nothing was read for sending.
- **Consent to include note text.** By default only `rating` + `date` leave the device. A trend review survives that easily; the free-text notes are the sensitive payload, so they ride only on an explicit opt-in.

Data minimization beats anonymization here: there is no safe way to scrub a journal entry while keeping its meaning, so the honest control is not sending it. The footer records which choice was made, so the note itself remains the audit trail.

The checkbox parser is part of the gate, not a detail. Only recognized truthy values count as consent: an unrecognized string, object, or empty response fails **closed**, because a consent control that guesses "yes" from an unknown host shape is not a consent control at all.

### 1.5 Retry What Is Worth Retrying

Gemini returns `503 — experiencing high demand` often enough that treating it as fatal would make AI Report feel broken. But not every failure deserves a retry: a bad API key fails identically every time, and burning attempts on it wastes quota and patience.

Retries are therefore **status-aware**. Transient failures (`429`, `5xx`, network) retry and advance to Flash Lite backups (the highest free-tier quota); `404`/unsupported-model and timeouts advance immediately; auth and safety failures abort on the first response. A 90-second total deadline caps the whole operation, and the final error names every model tried — "review failed" with no detail is indistinguishable from a bug in our own code.

### 1.6 Failures Must Never Be Silent

Amplenote plugins run inside a note editor, so a thrown exception does not surface as a stack trace — it looks like *nothing happened*. The original fragments had exactly these holes: the plain flow had no error handling at all, and the AI flow's only failure path was a `console.error` inside a fire-and-forget `.then()` chain, invisible to the user.

Every stage now reports distinctly and with sanitized, capped detail: prompt failures, fetch failures, generation failures, creation failures, write failures (with rollback of the just-created empty note), and navigation failures ("saved, but could not be opened" — never misreported as lost). Navigation is judged by the host's documented result: `app.navigate` resolves `false` on rejection, so that boolean is converted into a failure rather than assumed to be success. Each guard has a test that fails if it is removed, because a guard that cannot fail is indistinguishable from a guard that does not work.

### 1.7 Trust the Model, but Not the Bytes

Mood notes are user text interpolated into a prompt; model output is provider bytes interpolated into a note. Neither is trusted with structure:

- Notes are sanitized to a single line, capped, wrapped in `<mood_ratings>` tags, and the prompt instructs the model to treat tagged content strictly as data.
- Model fields are single-line collapsed and length-capped at parse time, then markdown-escaped at render time — two independent layers, so neither failure alone can inject a heading, list, or code fence into the note. Since every field is one line, only its first character can open a block; that character is explicitly neutralized too (`-`, `+`, `=`, `1.`/`1)`), and a literal backslash is escaped exactly once.
- Upstream error strings are collapsed and capped before they reach an alert, so a provider diagnostic cannot masquerade as note structure in a dialog either.

This was never an XSS surface — the plugin produces markdown, not HTML — it is a *structure* surface, and structure is the product.

### 1.8 Non-Destructive by Construction

The plugin only ever *creates*: `createNote`, `insertNoteContent`, `navigate`, and `deleteNote` solely to roll back a newly created empty note when its insert fails. It never edits, moves, or deletes an existing note or rating. Notes land under a dedicated `-reports/-mood-ratings` tag with `MR_Report_`/`MR_AI_Review_` timestamped titles, so repeated runs accumulate as a dated series rather than colliding or overwriting.
