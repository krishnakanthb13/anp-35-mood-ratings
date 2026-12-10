/**
 * @file security.js
 * @description Defensive helpers for untrusted input: single-line text sanitizing for
 * third-party payloads, and transport verification for followed redirects. No app.* calls.
 */

// Invisible formatting characters stripped outright (soft hyphen, Arabic letter mark,
// Mongolian vowel separator, zero-width space, BOM). Spacing these would corrupt words.
const INVISIBLE_CHARS = /[\u00AD\u061C\u180E\u200B\uFEFF]/g;

// C0/C1 control characters plus bidi overrides (Trojan Source) and line separators.
// Matching control characters is the point here, hence the lint suppression.
// Zero-width joiner/non-joiner (U+200C/U+200D) are deliberately kept: they carry
// meaning in emoji sequences and several scripts.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u2028-\u202F\u2066-\u2069]/g;

/**
 * Collapses untrusted text onto a single line and caps its length.
 *
 * Provider payloads are interpolated into markdown, where a newline would start a new
 * block (a heading, list, or code fence) and break out of the layout we own. Removing
 * every line break keeps the text inline, so it can only ever be content.
 *
 * @param {any} value - Candidate text from an untrusted source.
 * @param {number} [maxLength=500] - Maximum characters kept before truncating.
 * @returns {string} - Single-line text, or an empty string for non-strings.
 */
export function sanitizeInline(value, maxLength = 500) {
  if (typeof value !== "string") return "";
  if (maxLength <= 0) return "";

  const cleaned = value.replace(INVISIBLE_CHARS, "").replace(UNSAFE_CHARS, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) return cleaned;

  // Enforce the cap in the same unit it is measured in (UTF-16 code units) while
  // iterating by code point, so an astral character is never split in half.
  let truncated = "";
  for (const char of cleaned) {
    if (truncated.length + char.length > maxLength - 1) break;
    truncated += char;
  }

  return `${truncated.trimEnd()}…`;
}

/**
 * Safely trims a value that is expected to be a string.
 *
 * User-editable settings and prompt selections are not guaranteed to be strings, so
 * `(value || "").trim()` would throw a TypeError deep inside a formatting helper. This
 * returns an empty string instead, letting the caller's existing fallback take over.
 *
 * @param {any} value - Candidate string.
 * @returns {string} - The trimmed string, or an empty string for non-strings.
 */
export function trimText(value) {
  return typeof value === "string" ? value.trim() : "";
}

const MARKDOWN_SPECIAL_CHARS = /([\\`*_[\]()#!|~])/g;

/**
 * Neutralizes Markdown and HTML syntax in untrusted text before it is embedded in
 * note markdown. Collapses newlines first so a value can never start a new block.
 * The returned text is always a single line, so only its first character can open
 * a block (list, ordered list, or thematic break); that character is escaped too.
 *
 * @param {any} value - Untrusted text.
 * @returns {string} - Single-line text with Markdown/HTML constructs escaped.
 */
export function escapeMarkdownInline(value) {
  if (typeof value !== "string") return "";

  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const escaped = normalized
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(MARKDOWN_SPECIAL_CHARS, "\\$1");

  // `*`, `#`, backticks, and `>` are covered above; `-`, `+`, `=`, and `1.` are
  // block starters that would otherwise render as structure at the start of a line.
  return escaped.replace(/^([-+=])/, "\\$1").replace(/^(\d+)([.)])/, "$1\\$2");
}

/**
 * Verifies that an outbound request URL is well-formed and uses `https:` before
 * the request is sent, so a misconfigured endpoint cannot downgrade transport.
 *
 * @param {string} url - The request URL about to be called.
 * @returns {void}
 * @throws {Error} - When the URL is malformed or not `https:`.
 */
export function assertHttpsUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Refusing to call the provider with a malformed URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Refusing to call the provider over an insecure (non-HTTPS) URL.");
  }
}

/**
 * Verifies that a followed redirect chain ended on `https:`.
 *
 * `fetch` follows cross-origin redirects by default, and a downgrade to `http:` would
 * expose the request. The final URL is authoritative, so it is checked after the request
 * rather than trusting the configured endpoint alone. Responses without a URL (test
 * doubles) are left alone; real responses always carry one.
 *
 * @param {object} response - A `fetch` response.
 * @param {string} [expectedHost] - When provided, the final URL must use this host.
 * @returns {void}
 * @throws {Error} - When the final URL is unparsable, not `https:`, or off-host.
 */
export function assertSecureResponseUrl(response, expectedHost) {
  const finalUrl = response?.url;
  if (typeof finalUrl !== "string" || !finalUrl) return;

  let parsed;
  try {
    parsed = new URL(finalUrl);
  } catch {
    throw new Error("The provider returned a response with a malformed URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("The provider redirected to an insecure (non-HTTPS) URL. Request blocked.");
  }

  if (expectedHost && parsed.host !== expectedHost) {
    throw new Error("The provider redirected to an unexpected host. Request blocked.");
  }
}
