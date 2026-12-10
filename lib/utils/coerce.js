/**
 * @file coerce.js
 * @description Defensive coercion for `app.prompt` responses: checkbox values and the
 * array/object shape of the returned answers. Pure, no app.* calls.
 */

import { DEFAULT_NUMBER_OF_DAYS, MAX_NUMBER_OF_DAYS } from "../constants.js";

const TRUE_TOKENS = new Set(["true", "1", "yes", "on", "checked"]);

/**
 * Coerces an `app.prompt` checkbox value to a boolean without the
 * `Boolean("false") === true` trap. Unrecognized values fail closed: a consent
 * checkbox must never be treated as checked just because the host returned an
 * unexpected shape.
 *
 * @param {any} value - Raw value returned by the host for a checkbox input.
 * @returns {boolean} - Whether the checkbox should be treated as checked.
 */
export function toBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) && value !== 0;
  if (typeof value === "string") return TRUE_TOKENS.has(value.trim().toLowerCase());
  return false;
}

/**
 * Normalizes an `app.prompt` result into a positional value array. Supports arrays,
 * label-keyed objects, and single primitive answers so a valid response is never
 * mistaken for a cancellation.
 *
 * @param {any} result - Raw `app.prompt` return value.
 * @param {Array<{ label?: string }>} [inputs=[]] - Inputs passed to `app.prompt`, in order.
 * @returns {any[]|null} - Positional values, or null when the prompt was cancelled.
 */
export function normalizePromptResult(result, inputs = []) {
  if (result === null || result === undefined) return null;
  if (Array.isArray(result)) {
    // An empty answers array means the host cancelled rather than collecting input.
    if (result.length === 0 && inputs.length > 0) return null;
    return result;
  }

  if (typeof result === "object") {
    // An empty object is a cancelled/empty prompt, not a set of blank answers.
    if (inputs.length > 0 && Object.keys(result).length === 0) return null;
    return inputs.map((input, index) => {
      const label = input?.label;
      if (label && Object.prototype.hasOwnProperty.call(result, label)) {
        return result[label];
      }
      return result[index];
    });
  }

  // A lone primitive answer (for example, a single checkbox prompt).
  return [result];
}

/**
 * Parses the "Number of Days Prior too?" answer into a positive integer number
 * of days. The prompt field is a free-text string, so blank or non-numeric
 * input falls back instead of poisoning the timestamp arithmetic with NaN.
 *
 * @param {any} value - Raw days value from the prompt.
 * @param {number} [fallback=10] - Days used when the value is not a positive number.
 * @returns {number} - Whole days between 1 and `MAX_NUMBER_OF_DAYS`.
 */
export function parseNumberOfDays(value, fallback = DEFAULT_NUMBER_OF_DAYS) {
  const parsed = Number(typeof value === "string" ? value.trim() : value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(MAX_NUMBER_OF_DAYS, Math.max(1, Math.floor(parsed)));
}
