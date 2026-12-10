/**
 * @file index.js
 * @description Barrel for the API layer: Amplenote app wrappers and the Gemini
 * REST client re-exported for the feature modules.
 */

export {
  getApiKey,
  requireApiKey,
  alert,
  alertFailure,
  prompt,
  getMoodRatings,
  createNote,
  deleteNote,
  insertNoteContent,
  openNote,
  setStatus,
} from "./amplenote.js";

export { PLUGIN_NAME } from "../constants.js";

export { generateContent, generateContentWithRetry, generateStructuredFields } from "./gemini.js";
