/**
 * @file moodRatings.js
 * @description Pure shaping of raw `app.getMoodRatings` results: descending sort,
 * the compact payload sent to the model, and readable rating timestamps. No app.* calls.
 */

import { MOOD_NOTE_MAX_LENGTH, MS_PER_SECOND } from "../constants.js";
import { sanitizeInline } from "./security.js";

/**
 * Sorts ratings by timestamp descending (newest first), without mutating the input.
 *
 * @param {any} ratings - Raw ratings from `app.getMoodRatings`.
 * @returns {Array<object>} - Ratings sorted newest first.
 */
export function sortByTimestampDesc(ratings) {
  if (!Array.isArray(ratings)) return [];
  return ratings.slice().sort((a, b) => (Number(b?.timestamp) || 0) - (Number(a?.timestamp) || 0));
}

/**
 * Formats a unix-seconds timestamp as `YYYY-MM-DD HH:MM` (UTC), or an empty
 * string when the timestamp is not a finite number. Models cannot reason about
 * raw unix seconds, so the payload carries this readable form instead.
 *
 * @param {any} timestamp - Unix timestamp in seconds.
 * @returns {string} - The formatted timestamp, or an empty string.
 */
export function formatRatingTimestamp(timestamp) {
  if (!Number.isFinite(timestamp)) return "";
  const date = new Date(timestamp * MS_PER_SECOND);
  if (Number.isNaN(date.getTime())) return "";
  const iso = date.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/**
 * Builds the compact payload sent to the model: only rating, note, and date per
 * entry (the uuid and raw unix timestamp stay client-side). Note text is free
 * user text interpolated into the prompt, so it is sanitized and capped — and
 * omitted entirely (empty string) unless the user explicitly opted in to
 * sharing it; ratings and dates alone still support a trend review.
 *
 * @param {Array<object>} ratings - Sorted ratings.
 * @param {boolean} [includeNotes=false] - Whether to include sanitized note text.
 * @returns {Array<{ rating: number|null, note: string, date: string }>} - The payload.
 */
export function toAiPayload(ratings, includeNotes = false) {
  if (!Array.isArray(ratings)) return [];
  return ratings.map((entry) => ({
    rating: typeof entry?.rating === "number" && Number.isFinite(entry.rating) ? entry.rating : null,
    note: includeNotes ? sanitizeInline(entry?.note, MOOD_NOTE_MAX_LENGTH) : "",
    date: formatRatingTimestamp(entry?.timestamp),
  }));
}
