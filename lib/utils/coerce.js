/**
 * @file coerce.js
 * @description Defensive coercion for `app.prompt` responses: checkbox values and the
 * array/object shape of the returned answers. Pure, no app.* calls.
 */

const TRUE_TOKENS = new Set(["true", "1", "yes", "on", "checked"]);
const FALSE_TOKENS = new Set(["", "false", "0", "no", "off", "unchecked"]);

/**
 * Coerces an `app.prompt` checkbox value to a boolean without the
 * `Boolean("false") === true` trap.
 *
 * @param {any} value - Raw value returned by the host for a checkbox input.
 * @returns {boolean} - Whether the checkbox should be treated as checked.
 */
export function toBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) && value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (TRUE_TOKENS.has(normalized)) return true;
    if (FALSE_TOKENS.has(normalized)) return false;
    // Some hosts echo the input label when checked; treat any other non-empty string as checked.
    return normalized.length > 0;
  }
  return Boolean(value);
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
  if (Array.isArray(result)) return result;

  if (typeof result === "object") {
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
 * @returns {number} - Whole days, at least 1.
 */
export function parseNumberOfDays(value, fallback = 10) {
  const parsed = Number(typeof value === "string" ? value.trim() : value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(1, Math.floor(parsed));
}
