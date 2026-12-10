# YouTube Video Preparation (PREP.md)

This document contains packaging metadata and a walkthrough script to assist in producing a video for the **Mood Ratings Plugin** (v0.0.16) in Amplenote. Sections 1–3 are user-facing: no installation walkthrough and no low-level developer jargon. Section 4 is a separate maintainer walkthrough for a developer audience.

**Published video:** https://youtu.be/F-4vfo9sGeA

---

## 1. Packaging Metadata

### Title Options
*   **Option A (Clear & Direct):** How to Use the Mood Ratings Plugin in Amplenote
*   **Option B (Benefit-Driven):** Boost Your Self-Reflection with Amplenote's Mood Ratings Plugin

### Thumbnail Plan
- **Background:** Use Amplenote's dark mode color (#1E1E1E) as the solid background color.
- **Text Formatting:**
  - **"AMPLENOTE PLUGIN:"** must be uppercase, using a vibrant Amplenote blue (#007AFF) or bold accent color, aligned to the center.
  - The **MOOD RATINGS** plugin name should be placed immediately below it in stark white, extra-large, bold typography.
- **Visual/Icon:** Place the official Amplenote logo/icon in the bottom right corner of the thumbnail.

### Description

📊 COMPLETE GUIDE TO THE MOOD RATINGS PLUGIN FOR AMPLENOTE

A straightforward, fact-based walkthrough of the Mood Ratings plugin for Amplenote. In this video, we cover both actions the plugin provides: a plain Report that writes your recent mood ratings verbatim into a new note, and an AI Report that turns the same window into a structured review — with your explicit consent before anything is sent.

Whether you log your mood daily or review your patterns weekly, you stay in control: note text is shared only if you opt in for that run, and every AI note records exactly what was sent. Links to the repository and documentation are below.

🔗 ESSENTIAL LINKS & RESOURCES
* Install this Plugin: https://www.amplenote.com/plugins/v7Xbc4NRfu2FerMmqMYNjPXa
* GitHub Repo: https://github.com/krishnakanthb13/anp-35-mood-ratings
* Try Amplenote (Sign Up): https://www.amplenote.com/signup?ref=7JGSMI4H0
* Explore My Amplenote Plugins: https://krishnakanthb13.github.io/A/
* Alternative Plugins Page: https://public.amplenote.com/Y3dy91/krishna-plugins
* Browse Official Amplenote Plugins: https://www.amplenote.com/plugins
* Support My Work & Development: https://krishnakanthb13.github.io/S/

🕒 VIDEO TIMESTAMPS

0:00 - Introduction & Overview
0:27 - Settings & Configuration
0:54 - Report: Your Verbatim Mood Record
1:37 - AI Report: Prompts, Models & Consent
2:36 - Review Styles Explained
3:02 - Reading Your AI Review Note
3:33 - Conclusion & Wrap-Up

📋 FEATURE BREAKDOWN

REPORT
* Days Prompt: Asks how many days back to include, defaulting to ten; blank or invalid answers fall back to ten, and cancelling does nothing.
* Verbatim Note: Writes the ratings newest-first as a plain JSON list in a new note titled MR_Report_ followed by a date-time stamp. An empty window still writes an empty list.

AI REPORT
* Consent First: Nothing is fetched or sent unless you check the required consent box for that run; including your note text is a separate, optional second choice.
* Five Prompts: Model dropdown, days back, review style, consent, and optional note-text sharing — each choice's consequence is stated in its label.
* Empty Window: If no ratings exist in the window, you get a clear alert and nothing is sent.

REVIEW STYLES
* Per-Rating List: A one-sentence overview, then one brief note per mood entry paired to its date, rating, and your note.
* Comprehensive Report: Summary, Trends, and Takeaways sections.
* Short Paragraph: A single brief summary paragraph.
* Detailed Paragraph: Key trends and takeaways in one fuller paragraph.

PRIVACY & PROVENANCE
* Data Minimization: By default only each entry's rating and date are shared; your note text stays on your device unless you opt in.
* Provenance Footer: Every AI note ends with what was sent, when, the data range, the review style, whether note text was included, and the model used.

#Amplenote #PKM #ProductivityTools #MoodTracking #Journaling #NoteTaking #SelfReflection

---

## 2. Gemini 3.8 Flash TTS Director Prompt

Use this complete prompt block directly in **Google AI Studio** (Speech / Audio generation workspace) or via the **Gemini API** using `gemini-3.8-flash-tts` or `gemini-3.8-flash-lite-tts`:

```text
AUDIO PROFILE:
Voice: Professional, friendly software developer and educator.
Accent: Clear, neutral American accent.
Pacing: Calm, articulate, conversational tempo.

SCENE:
Setting: Quiet recording studio, close-mic screencast narration with clean room tone and zero echo.

DIRECTOR'S NOTES:
Keep the delivery conversational and factual, without hype.
Place a long pause on its own line between sections.
Enunciate acronyms as separate letters, including A-I for AI and J-S-O-N for the report format.
Say note title prefixes as letters: em-ar for plain reports, em-ar A-I for AI reviews.

TRANSCRIPT:
[warmly] Hello everyone, and welcome! In this video, we're doing a complete walkthrough of the Mood Ratings plugin for Amplenote, available through the Amplenote Plugin Marketplace. It gives you two actions for the mood ratings you have already recorded: a plain Report, and an A-I Report. Both look back over a stretch of days you choose, and both write their results into a brand-new note.

<long pause>

[clear enunciate] First, settings and configuration. There is just one setting to know about: the Gemini A-P-I Key. You only need it for the A-I Report. The plain Report needs no key at all, and never touches the network. If you use the A-I Report, add your own key from Google AI Studio in this plugin's settings, and the action will remind you if it is missing instead of opening its prompts.

<long pause>

Moving on to our first feature, the plain Report. You run it, it asks for one thing: how many days back to include, with ten prefilled. You can type any number. If the answer is blank or not a number, it simply falls back to ten days. Canceling the prompt quietly does nothing.

<long pause>

The report then opens a new note, titled em-ar Report followed by a date and time stamp, and writes your ratings newest first as a plain J-S-O-N list, exactly as recorded. If the window has no ratings, it still writes the note, containing an empty list. That is the whole point of this action: a verbatim record you can audit later, with no interpretation added.

<long pause>

Next is the A-I Report. It also starts by checking your A-P-I key, and only then shows five prompts. First, the Gemini model dropdown, with a recommended model preselected. Second, the same days-back question, again defaulting to ten days.

<long pause>

Third is the review style dropdown, which we will look at in a moment. Fourth is the consent checkbox, labeled as required, and unchecked by default. Without it, the run stops with a clear message, and nothing is fetched or sent. Fifth is an optional second checkbox for including your mood note text. By default that stays off, so only each entry's rating and date are shared.

<long pause>

If the chosen window contains no mood ratings at all, the A-I Report tells you so and sends nothing. And if the chosen model is busy, the plugin simply tries again, and can move on to a backup model, so a busy moment does not end your run.

<long pause>

Now, the review styles. The default is the per-rating list: a one-sentence overview, then one brief note per mood entry, paired with its date, rating, and your own note. The comprehensive report gives you summary, trends, and takeaways sections. The short paragraph is just a brief overall summary. And the detailed paragraph carries the key trends and takeaways in a single fuller paragraph.

<long pause>

Finally, reading your A-I review note. It opens a new note titled em-ar A-I Review, followed by a date and time stamp, in whichever style you picked, and every review follows the same layout, whichever model answered. At the bottom, a provenance footer records exactly what was sent, when, the data range, the review style, whether note text was included, and the model used. If the note saves but cannot open for any reason, the plugin tells you the review is saved, rather than leaving you guessing.

<long pause>

[warmly] That covers the Mood Ratings plugin: a verbatim report for the record, and a consent-first A-I review for reflection, with your note text shared only when you explicitly choose it. The repository link and full documentation are in the description below. Thanks for watching!
```

When generating audio through the Gemini API with the GenAI SDK, explicitly disable automatic function calling so the request stays a single, predictable generation:

```python
config = {
    'response_modalities': ["AUDIO"],
    'speech_config': ...,
    'automatic_function_calling': {'disable': True}
}
```

---

## 3. Walkthrough Script (Fact-Based & User-Focused)

### **Introduction & Overview**
> **Speaker**: "Hello everyone, and welcome! In this video, we're doing a complete walkthrough of the Mood Ratings plugin for Amplenote, available through the Amplenote Plugin Marketplace. It gives you two actions for the mood ratings you have already recorded: a plain Report, and an AI Report. Both look back over a stretch of days you choose, and both write their results into a brand-new note."

---

### **Settings & Configuration Overview**
> **Speaker**: "First, settings and configuration. There is just one setting to know about: the Gemini API Key. You only need it for the AI Report. The plain Report needs no key at all, and never touches the network.
>
> If you use the AI Report, add your own key in this plugin's settings, and the action will remind you if it is missing instead of opening its prompts.
>
> **TL;DR Setting:**
> - **Gemini API Key**: Required only for AI Report; the key comes from Google AI Studio, and a missing key stops the AI flow with a helpful alert before any prompt appears."

---

### **Feature 1: Report — Your Verbatim Record**
> **Speaker**: "Moving on to our first feature, the plain Report. You run it, it asks for one thing: how many days back to include, with ten prefilled. You can type any number. If the answer is blank or not a number, it simply falls back to ten days. Canceling the prompt quietly does nothing.
>
> The report then opens a new note, titled MR_Report_ followed by a date and time stamp, and writes your ratings newest first as a plain JSON list, exactly as recorded. If the window has no ratings, it still writes the note, containing an empty list. That is the whole point of this action: a verbatim record you can audit later, with no interpretation added.
>
> **TL;DR Options:**
> - **Days prompt**: Defaults to ten; blank or invalid input falls back to ten; cancelling is silent.
> - **Output note**: Title starts with `MR_Report_`, ratings newest-first as JSON, empty window writes an empty list."

---

### **Feature 2: AI Report — Prompts, Models & Consent**
> **Speaker**: "Next is the AI Report. It also starts by checking your API key, and only then shows five prompts. First, the Gemini model dropdown, with a recommended model preselected. Second, the same days-back question, again defaulting to ten days.
>
> Third is the review style dropdown, which we will look at in a moment. Fourth is the consent checkbox, labeled as required, and unchecked by default. Without it, the run stops with a clear message, and nothing is fetched or sent. Fifth is an optional second checkbox for including your mood note text. By default that stays off, so only each entry's rating and date are shared.
>
> If the chosen window contains no mood ratings at all, the AI Report tells you so and sends nothing. And if the chosen model is busy, the plugin simply tries again, and can move on to a backup model, so a busy moment does not end your run.
>
> **TL;DR Options:**
> - **Model dropdown**: Recommended model preselected; backup models are tried if the first is unavailable.
> - **Consent (required)**: Unchecked by default; without it, nothing is fetched or sent.
> - **Include note text (optional)**: Unchecked by default; rating and date only are shared unless you opt in.
> - **Empty window**: A clear alert, and nothing is sent."

---

### **Feature 3: Review Styles Explained**
> **Speaker**: "Now, the review styles. The default is the per-rating list: a one-sentence overview, then one brief note per mood entry, paired with its date, rating, and your own note. The comprehensive report gives you summary, trends, and takeaways sections. The short paragraph is just a brief overall summary. And the detailed paragraph carries the key trends and takeaways in a single fuller paragraph.
>
> **TL;DR Options:**
> - **Per-rating list (default)**: Overview plus one brief note per entry, paired to its date, rating, and note.
> - **Comprehensive report**: Summary, Trends, and Takeaways sections.
> - **Short paragraph**: One brief overall summary.
> - **Detailed paragraph**: Key trends and takeaways in one fuller paragraph."

---

### **Feature 4: Reading Your AI Review Note**
> **Speaker**: "Finally, reading your AI review note. It opens a new note titled MR_AI_Review_, followed by a date and time stamp, in whichever style you picked, and every review follows the same layout, whichever model answered. At the bottom, a provenance footer records exactly what was sent, when, the data range, the review style, whether note text was included, and the model used. If the note saves but cannot open for any reason, the plugin tells you the review is saved, rather than leaving you guessing.
>
> **TL;DR Options:**
> - **Output note**: Title starts with `MR_AI_Review_`; layout is identical in every style and run.
> - **Provenance footer**: What was sent, when, data range, review style, note-text choice, and model used.
> - **Saved but not opened**: Reported honestly as saved, never as lost."

---

### **Conclusion & Wrap-Up**
> **Speaker**: "That covers the Mood Ratings plugin: a verbatim report for the record, and a consent-first AI review for reflection, with your note text shared only when you explicitly choose it. The repository link and full documentation are in the description below. Thanks for watching!"

---

## 4. Maintainer Code Walkthrough (Separate Section — Not for the User Video)

For a developer/maintainer audience only. Covers architecture and edge cases deliberately excluded from Sections 2–3:

- **Entry & commands:** `mood-ratings.js` maps `appOption` `Report` → `runMoodReport`, `AI Report` → `runAiMoodReview`. No `noteOption`/`insertText`/`replaceText`. Sole setting: `Gemini API Key` (`lib/api/amplenote.js` `getApiKey`, non-string-safe).
- **Consent gate order:** `requireApiKey` → five-input prompt → fail-closed `toBoolean` (recognized truthy tokens only) → abort before any fetch if unchecked. `normalizePromptResult` treats empty arrays/objects as cancellation.
- **Data minimization:** `toAiPayload(ratings, includeNotes=false)` projects `{rating, note, date}` only (no uuid/raw timestamp); notes sanitized single-line, capped at 500 chars, wrapped in `<mood_ratings>` guard tags.
- **Bounded window:** `getMoodRatings(from, to=now)`; `parseNumberOfDays` clamps to 3,650 days via `MAX_NUMBER_OF_DAYS`.
- **Structured output:** unified schema `{summary, trends, takeaways, perRating[{index, observation}]}`; per-mode required field (`perRating` for per-rating mode); deterministic rendering in `lib/utils/markdown.js` pairs observations by reported `index` (position fallback); per-rating token budget scales with count, capped at 8,192.
- **Network hardening:** direct REST transport (no SDK), `x-goog-api-key` header, `Accept: application/json`, redirect pinned to HTTPS + `GEMINI_HOST`, 45s request / 90s total deadlines, status-aware retry (2 attempts/model) then Flash Lite fallback chain.
- **Write path:** shared `lib/features/reportNote.js` (`saveReportNote`) — create → chunked `insertNoteContent` (90k chunks, code-point-safe, host 100k limit) → rollback delete on failure; `openNote` converts navigate `false` to a thrown error. Saving status is cleared before failure alerts.
- **Modularity & gates:** `lib/constants.js`, `lib/api/`, `lib/utils/`, `lib/features/`; entry + lib carry full JSDoc. Tests: 206 Jest tests / 11 suites, all mocked (no network). Bundle: `node esbuild.js 35` → `build/mood-ratings.compiled.js` (34,616 bytes, IIFE).
- **Known deferred item (V1):** Gemini model catalog IDs are mirrored from `anp-30-quotes` and not yet live-verified; verification requires a real API key against `GET /v1beta/models` (unauthenticated returns 403). Fallback chain mitigates a wrong default; a wholly stale catalog would fail AI Report after exhausting models. See `ds.md`.
