# Social Media — Mood Ratings Plugin (`anp-35-mood-ratings`)

## Released: Mood Ratings Plugin v0.0.16

### LinkedIn

```text
Released: Mood Ratings Plugin v0.0.16 for Amplenote 🚀

Your mood ratings tell a story — this update makes sure every report tells it accurately, privately, and reliably.

Mood Ratings gives you two actions right inside Amplenote:
• Report — a plain, verbatim record of your recent ratings as JSON, no key and no network needed.
• AI Report — a Gemini-powered review of the same window, in the style you choose: a per-rating list, a comprehensive report, or a focused paragraph.

Privacy comes first, by design:
• Nothing is sent anywhere unless you explicitly agree in that run — and if the answer is unclear, the plugin now safely treats it as no.
• Your private mood note text is only included if you opt in; by default only the rating and date are shared.
• Every AI note ends with a footer showing exactly what was sent, so the note itself is the audit trail.

What's new in v0.0.16:
• Per-rating reviews are now paired to the exact entry they describe, even over long windows.
• Long reports write reliably, navigation problems are reported honestly, and model output can no longer inject stray lists or headings into your notes.
• 34 new regression tests (206 total) lock all of it in, and the project now ships with per-plugin npm scripts and a GPLv3 LICENSE.

Get it on GitHub: https://github.com/krishnakanthb13/anp-35-mood-ratings
Watch the walkthrough: https://youtu.be/F-4vfo9sGeA
Install the plugin: https://www.amplenote.com/plugins/v7Xbc4NRfu2FerMmqMYNjPXa

#OpenSource #Dev #Update #Amplenote #PKM #NoteTaking
```

### Twitter/X

```text
🚀 Released: Mood Ratings Plugin v0.0.16 — consent-first AI mood reviews for Amplenote, now hardened for privacy and long windows. https://github.com/krishnakanthb13/anp-35-mood-ratings 🎬 https://youtu.be/F-4vfo9sGeA #Amplenote
```

### Bluesky

```text
🚀 Mood Ratings Plugin v0.0.16 for Amplenote is out: consent-first AI mood reviews, now hardened for privacy and long windows. 🎬 https://youtu.be/F-4vfo9sGeA https://github.com/krishnakanthb13/anp-35-mood-ratings #Amplenote #PKM
```

### Mastodon

```text
Released: Mood Ratings Plugin v0.0.16 for Amplenote 🚀

Two actions, one dataset: a verbatim JSON Report, and an AI Report that sends data only with your explicit consent (note text only on opt-in). Consent now fails closed, observations pair to their exact entries, long notes write reliably, and navigation is reported honestly — 206 tests.

https://github.com/krishnakanthb13/anp-35-mood-ratings
🎬 Watch: https://youtu.be/F-4vfo9sGeA

#Amplenote #OpenSource #PKM #NoteTaking
```

### Reddit

**Suggested subreddits:** r/Amplenote (primary), r/NoteTaking, r/PKM

**Suggested title:** I hardened my Amplenote mood-ratings plugin: consent that fails closed, and AI reviews paired to the exact entry

```markdown
I maintain a small Amplenote plugin that turns your recorded mood ratings into two kinds of notes: a plain verbatim JSON report, and an AI-generated review (via Gemini, using your own API key) in one of four styles — per-rating list, comprehensive report, short paragraph, or detailed paragraph.

The interesting part of the latest release (v0.0.16) wasn't a new feature — it was making the existing promises actually true:

**Privacy that fails closed.** The AI flow already required an explicit per-run consent checkbox before fetching anything. An audit showed the checkbox parser treated *unrecognized* values as "checked". Now only recognized truthy values count, empty prompt results count as cancellation, and note text (the sensitive part) is sent only on a separate opt-in — by default just rating + date leave the device. Every AI note also embeds a footer with the exact payload sent, when, and which model answered, so the note is its own audit trail.

**Correctness at the edges.** `app.navigate` signals failure by resolving `false` rather than throwing — the plugin now honors that instead of declaring success. Long plain reports used to risk blowing Amplenote's 100k-per-call insert limit; content is now chunked into sequential appends that concatenate byte-for-byte, with surrogate pairs never split. And per-rating AI reviews now carry an explicit index per observation, so the dated list pairs each comment to the right entry by data rather than by return order.

**Containment.** Model output is schema-constrained JSON rendered deterministically by the plugin (same layout every run), single-line collapsed, capped, and markdown-escaped — including the leading characters that could otherwise become lists or headings in the note.

Everything is covered by 206 Jest tests (34 new regression tests for this pass), with the full audit and resolution log checked in as ds.md — including one honestly-deferred item: verifying the Gemini model catalog needs a live API key, which this environment doesn't have.

Plugin: https://github.com/krishnakanthb13/anp-35-mood-ratings
🎬 Video walkthrough: https://youtu.be/F-4vfo9sGeA
📦 Install: https://www.amplenote.com/plugins/v7Xbc4NRfu2FerMmqMYNjPXa

Happy to answer questions about the consent design, the chunking approach, or the index-pairing trick.
```

