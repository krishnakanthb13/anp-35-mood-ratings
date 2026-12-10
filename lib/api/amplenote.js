/**
 * @file amplenote.js
 * @description Thin wrappers around the Amplenote `app.*` interface. This is the
 * only module besides the entry point that may touch `app`.
 */

import { ERROR_MESSAGE_MAX_LENGTH, NOTE_CONTENT_CHUNK_SIZE, PLUGIN_NAME, SETTING_API_KEY } from "../constants.js";
import { sanitizeInline } from "../utils/security.js";

const MISSING_API_KEY_MESSAGE =
  'No Gemini API key found. Add a "Gemini API Key" setting to this plugin note (get one at https://aistudio.google.com/app/apikey), then try again.';

/**
 * Reads the Gemini API key from the plugin settings.
 *
 * The setting comes from a hand-editable metadata table, so it is not guaranteed to be
 * a string. Coercing through `.trim()` directly would throw a TypeError and surface as
 * an unhandled error from every AI action instead of the "no API key" alert.
 *
 * @param {object} app - Amplenote API object.
 * @returns {string} - The trimmed key, or an empty string when unset or not a string.
 */
export function getApiKey(app) {
  const value = app?.settings?.[SETTING_API_KEY];
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Reads the API key, alerting the user once when it is missing.
 *
 * @param {object} app - Amplenote API object.
 * @returns {Promise<string|null>} - The key, or null after alerting when unset.
 */
export async function requireApiKey(app) {
  const apiKey = getApiKey(app);
  if (apiKey) return apiKey;

  await alert(app, MISSING_API_KEY_MESSAGE, { preface: PLUGIN_NAME });
  return null;
}

/**
 * Resolves an `app.*` method bound to `app`, or throws when it is unavailable.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} method - Name of the method on `app`.
 * @returns {Function} - The bound method.
 * @throws {Error} - When `app[method]` is not a function.
 */
function requireAppMethod(app, method) {
  if (typeof app?.[method] !== "function") {
    throw new Error(`Amplenote API method "app.${method}" is unavailable.`);
  }
  return app[method].bind(app);
}

/**
 * Shows a message to the user.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} message - Message body.
 * @param {object} [options] - Extra `app.alert` options (e.g. `preface`, `actions`).
 * @returns {Promise<any>} - The selected action value, or null when dismissed.
 */
export async function alert(app, message, options = {}) {
  return requireAppMethod(app, "alert")(message, options);
}

/**
 * Alerts the user about a failure, sanitizing the upstream message first.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} summary - Fixed, trusted lead-in describing what failed.
 * @param {any} err - The caught error.
 * @returns {Promise<void>}
 */
export async function alertFailure(app, summary, err) {
  const detail = sanitizeInline(err?.message, ERROR_MESSAGE_MAX_LENGTH);
  await alert(app, detail ? `${summary}\n\n${detail}` : summary, { preface: PLUGIN_NAME });
}

/**
 * Sets a transient status message in the host UI when supported. Purely
 * cosmetic: failures are ignored.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} message - Status text (empty string clears it).
 * @returns {void}
 */
export function setStatus(app, message) {
  const setStatusFn = app?.context?.setStatus;
  if (typeof setStatusFn !== "function") return;
  try {
    setStatusFn.call(app.context, message);
  } catch {
    // Status is purely cosmetic; ignore failures.
  }
}

/**
 * Prompts the user with input fields.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} message - Prompt message.
 * @param {object} options - `app.prompt` options including `inputs`.
 * @returns {Promise<any>} - The collected values, or null when cancelled.
 */
export async function prompt(app, message, options) {
  return requireAppMethod(app, "prompt")(message, options);
}

/**
 * Fetches mood ratings recorded on or after the given unix timestamp (seconds).
 *
 * @param {object} app - Amplenote API object.
 * @param {number} from - Unix timestamp in seconds; ratings on or after this time.
 * @param {number} [to] - Unix timestamp in seconds; ratings before this time.
 * @returns {Promise<Array>} - The ratings in the window.
 */
export async function getMoodRatings(app, from, to) {
  const getRatings = requireAppMethod(app, "getMoodRatings");
  return to === undefined ? getRatings(from) : getRatings(from, to);
}

/**
 * Creates a note with the given name and tags.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} name - Note title.
 * @param {string[]} tags - Tags to apply.
 * @returns {Promise<string>} - UUID of the new note.
 */
export async function createNote(app, name, tags) {
  return requireAppMethod(app, "createNote")(name, tags);
}

/**
 * Appends markdown content to an existing note.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} uuid - Target note UUID.
 * @param {string} content - Markdown to insert.
 * @returns {Promise<void>}
 */
export async function insertNoteContent(app, uuid, content) {
  if (typeof uuid !== "string" || !uuid.trim()) {
    throw new Error("Cannot insert content: missing target note UUID.");
  }
  const insert = requireAppMethod(app, "insertNoteContent");
  if (typeof content !== "string" || content.length <= NOTE_CONTENT_CHUNK_SIZE) {
    return insert({ uuid }, content, { atEnd: true });
  }

  // `app.insertNoteContent` rejects a single call over 100k characters; appending
  // chunks preserves the exact concatenated content while staying under the limit.
  for (const chunk of splitContentChunks(content, NOTE_CONTENT_CHUNK_SIZE)) {
    await insert({ uuid }, chunk, { atEnd: true });
  }
}

/**
 * Splits text into chunks of at most `maxLength` UTF-16 units, iterating by code
 * point so a surrogate pair is never cut in half.
 *
 * @param {any} content - Candidate note content.
 * @param {number} [maxLength=NOTE_CONTENT_CHUNK_SIZE] - Maximum units per chunk.
 * @returns {string[]} - One or more chunks whose concatenation equals the input.
 */
export function splitContentChunks(content, maxLength = NOTE_CONTENT_CHUNK_SIZE) {
  if (typeof content !== "string" || content.length <= maxLength) return [content];

  const chunks = [];
  let current = "";
  for (const char of content) {
    if (current.length + char.length > maxLength) {
      chunks.push(current);
      current = "";
    }
    current += char;
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Deletes a note by UUID.
 *
 * @param {object} app - Amplenote API object.
 * @param {string} uuid - Target note UUID.
 * @returns {Promise<any>} - The result of `app.deleteNote`.
 * @throws {Error} - When the UUID is missing or the method is unavailable.
 */
export async function deleteNote(app, uuid) {
  if (typeof uuid !== "string" || !uuid.trim()) {
    throw new Error("Cannot delete note: missing target note UUID.");
  }
  return requireAppMethod(app, "deleteNote")({ uuid });
}

/**
 * Navigates the client to the given note.
 *
 * `app.navigate` signals an invalid/unopenable target by resolving `false` rather
 * than throwing, so that result is converted into an error here. Callers already
 * treat a thrown navigation failure as "saved, but could not be opened".
 *
 * @param {object} app - Amplenote API object.
 * @param {string} uuid - Target note UUID.
 * @returns {Promise<void>}
 * @throws {Error} - When the UUID is missing or the host rejects the navigation.
 */
export async function openNote(app, uuid) {
  if (typeof uuid !== "string" || !uuid.trim()) {
    throw new Error("Cannot open note: missing target note UUID.");
  }
  const navigated = await requireAppMethod(
    app,
    "navigate",
  )(`https://www.amplenote.com/notes/${encodeURIComponent(uuid)}`);
  if (navigated === false) {
    throw new Error("The navigation request for the new note was rejected by the host.");
  }
}
