/**
 * @file markdown.js
 * @description Pure markdown builders for the plain mood report and the AI review
 * note. The layout is owned here, not by the model, so it stays consistent across
 * models and runs. No app.* calls.
 */

import { NO_PROSE_FALLBACK, REVIEW_MODES } from "../constants.js";
import { formatRatingTimestamp } from "./moodRatings.js";
import { escapeMarkdownInline, trimText } from "./security.js";

/**
 * Builds the plain report body: the days heading followed by the raw ratings as
 * a pretty-printed JSON code block, newest first.
 *
 * @param {Array<object>} ratings - Sorted ratings.
 * @param {number} numberOfDays - Lookback window in days, shown in the heading.
 * @returns {string} - The rendered report body.
 */
export function renderPlainReport(ratings, numberOfDays) {
  const list = Array.isArray(ratings) ? ratings : [];
  return `- Mood Ratings for the Last **${numberOfDays} Days**:\n\n\`\`\`\n${JSON.stringify(list, null, 1)}\n\`\`\``;
}

/**
 * Wraps a sentence into a bullet point.
 *
 * @param {string} text - The bullet text.
 * @returns {string} - A markdown bullet line.
 */
function bullet(text) {
  return `- ${text}`;
}

/**
 * Normalizes a structured list field into escaped bullet lines, falling back
 * when the model returned nothing usable.
 *
 * @param {string[]} values - Raw list items from the model.
 * @returns {string[]} - Escaped, non-empty bullet texts.
 */
function toBulletTexts(values) {
  const items = (Array.isArray(values) ? values : [values])
    .map((item) => escapeMarkdownInline(trimText(item)))
    .filter(Boolean);
  return items.length ? items : [NO_PROSE_FALLBACK];
}

/**
 * Renders one per-rating observation paired with its source rating. The pairing
 * is positional: the prompt asks for exactly one observation per input rating,
 * in input order, so index `i` of the model output belongs to rating `i`.
 *
 * @param {object} observation - Normalized `{ observation }` item.
 * @param {object} source - The source rating at the same index.
 * @returns {string} - The bullet line.
 */
function renderPerRatingBullet(observation, source) {
  const dateLabel = escapeMarkdownInline(formatRatingTimestamp(source?.timestamp)) || "Unknown date";
  const ratingLabel = Number.isFinite(source?.rating) ? String(source.rating) : "?";
  const note = escapeMarkdownInline(trimText(source?.note));
  const notePart = note ? ` — ${note}` : "";
  return bullet(
    `**${dateLabel} · Rating ${ratingLabel}**${notePart}: ${escapeMarkdownInline(observation?.observation)}`,
  );
}

/**
 * Builds the AI review body from the structured fields. The review mode decides
 * which sections render: per-rating observations, summary + trends + takeaways,
 * or a single summary paragraph.
 *
 * @param {object} params - Render parameters.
 * @param {object} params.fields - Structured fields returned by the model.
 * @param {Array<object>} params.ratings - Source ratings, sorted newest first.
 * @param {string} params.mode - One of `REVIEW_MODES`.
 * @returns {string} - The rendered review body.
 */
export function renderAiReview({ fields, ratings, mode }) {
  const summary = escapeMarkdownInline(trimText(fields?.summary));
  const sourceRatings = Array.isArray(ratings) ? ratings : [];

  if (mode === REVIEW_MODES.COMPREHENSIVE) {
    const trends = toBulletTexts(fields?.trends).map(bullet).join("\n");
    const takeaways = toBulletTexts(fields?.takeaways).map(bullet).join("\n");
    return [
      "### Summary",
      "",
      summary || NO_PROSE_FALLBACK,
      "",
      "### Trends",
      "",
      trends,
      "",
      "### Takeaways",
      "",
      takeaways,
    ].join("\n");
  }

  if (mode === REVIEW_MODES.SIMPLE || mode === REVIEW_MODES.COMPREHENSIVE_SIMPLE) {
    return summary || NO_PROSE_FALLBACK;
  }

  const observations = Array.isArray(fields?.perRating) ? fields.perRating : [];
  // Pair observations to source ratings by the model-reported index when valid,
  // falling back to their response position. Sorting by the resolved index keeps
  // the list ordered newest-first even if the model returns objects out of order.
  const paired = observations
    .map((observation, position) => {
      const reported = observation?.index;
      const resolved =
        Number.isInteger(reported) && reported >= 0 && reported < sourceRatings.length ? reported : position;
      return { observation, resolved, position };
    })
    .sort((a, b) => a.resolved - b.resolved || a.position - b.position);
  const lines = paired.map(({ observation, resolved }) => renderPerRatingBullet(observation, sourceRatings[resolved]));

  const sections = [];
  if (summary) sections.push(summary);
  sections.push(lines.length ? lines.join("\n") : bullet(NO_PROSE_FALLBACK));
  return sections.join("\n\n");
}

/**
 * Appends the provenance footer to a rendered AI review body. `ratingsJson` is
 * the compact payload that was sent to the model, so the note stays auditable.
 *
 * @param {string} body - The rendered markdown body.
 * @param {object} params - Footer metadata.
 * @param {string} params.ratingsJson - Compact JSON payload sent to the model.
 * @param {string} params.title - The note title (also stamped as `When`).
 * @param {number} params.numberOfDays - Lookback window in days.
 * @param {string} params.reviewStyle - Review style mode (`REVIEW_MODES` value) recorded in the footer.
 * @param {boolean} params.includeNoteText - Whether mood note text was sent to the model.
 * @param {string} params.model - The Gemini model id used.
 * @returns {string} - The full note markdown.
 */
export function buildAiReviewNoteMarkdown(
  body,
  { ratingsJson, title, numberOfDays, reviewStyle, includeNoteText, model },
) {
  const footer = [
    `> Mood Ratings: ${ratingsJson}.`,
    `> When: ${title}.`,
    `> Data Range: For the Last ${numberOfDays} Days.`,
  ];

  footer.push(`> Review Style: ${escapeMarkdownInline(trimText(reviewStyle))}.`);

  footer.push(`> Include Mood Note Text: ${includeNoteText}.`);
  footer.push(`> Model: ${escapeMarkdownInline(trimText(model))}.`);

  return `${trimText(body)}\n${footer.join("\n")}`;
}
