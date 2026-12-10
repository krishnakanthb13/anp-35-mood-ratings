/**
 * @file datetime.js
 * @description Pure date/time formatting helpers for report note names and the
 * mood-ratings lookback window. No app.* calls.
 */

import { MS_PER_SECOND, SECONDS_PER_DAY } from "../constants.js";

/**
 * Zero-pads a date/time component to two digits.
 *
 * @param {number} value - Component value (e.g. month, day, or hour).
 * @returns {string} - Two-digit string.
 */
const pad = (value) => String(value).padStart(2, "0");

/**
 * Builds a compact `YYMMDD_HHMMSS` stamp used in generated note titles.
 *
 * @param {Date} [date=new Date()] - The moment to stamp.
 * @returns {string} - The stamp, e.g. `261208_143012`.
 */
export function formatStamp(date = new Date()) {
  const yymmdd = `${pad(date.getFullYear() % 100)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const hhmmss = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${yymmdd}_${hhmmss}`;
}

/**
 * Builds a report note title: `<Prefix>_<stamp>`, e.g. `MR_Report_261208_143012`
 * or `MR_AI_Review_261208_143012`.
 *
 * @param {string} prefix - Title prefix such as `MR_Report` or `MR_AI_Review`.
 * @param {Date} [date=new Date()] - The moment to stamp.
 * @returns {string} - The composed note title.
 */
export function buildReportTitle(prefix, date = new Date()) {
  return `${prefix}_${formatStamp(date)}`;
}

/**
 * Computes the `from` unix timestamp (seconds) for `app.getMoodRatings`: now
 * minus `numberOfDays` days.
 *
 * @param {number} numberOfDays - Lookback window in days (already validated).
 * @param {number} [nowMs=Date.now()] - Reference time in milliseconds.
 * @returns {number} - Unix timestamp in seconds.
 */
export function fromTimestampSeconds(numberOfDays, nowMs = Date.now()) {
  return Math.floor(nowMs / MS_PER_SECOND) - SECONDS_PER_DAY * numberOfDays;
}

/**
 * Converts a millisecond timestamp to whole unix seconds (UTC). Used as the
 * exclusive upper bound (`to`) of the `app.getMoodRatings` window.
 *
 * @param {number} [nowMs=Date.now()] - Reference time in milliseconds.
 * @returns {number} - Unix timestamp in seconds.
 */
export function currentTimestampSeconds(nowMs = Date.now()) {
  return Math.floor(nowMs / MS_PER_SECOND);
}
