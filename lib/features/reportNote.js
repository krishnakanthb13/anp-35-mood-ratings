/**
 * @file reportNote.js
 * @description Shared transactional note write for both report flows: create the
 * note, insert the markdown, and roll back the newly created note if the insert
 * fails. Single-sourced so both features report failures identically.
 */

import { alertFailure, createNote, deleteNote, insertNoteContent, setStatus } from "../api/index.js";
import { TAG_MOOD_REPORTS } from "../constants.js";

/**
 * Creates a mood-report/review note and writes the rendered markdown into it.
 *
 * On an insert failure the just-created (empty) note is deleted, and the alert
 * reports whether the rollback succeeded. Existing notes are never touched.
 *
 * @param {object} app - Amplenote API object.
 * @param {object} params - Save parameters.
 * @param {string} params.title - Note title.
 * @param {string} params.markdown - Rendered note body.
 * @param {string} params.noun - "report" or "review", used in messages.
 * @returns {Promise<string|null>} - The new note UUID, or null after alerting.
 */
export async function saveReportNote(app, { title, markdown, noun }) {
  let uuid;
  try {
    uuid = await createNote(app, title, [TAG_MOOD_REPORTS]);
    await insertNoteContent(app, uuid, markdown);
    return uuid;
  } catch (err) {
    let summary = `Could not create the mood ratings ${noun} note.`;
    if (uuid) {
      summary = `Could not write the ${noun} into the new note (${uuid}).`;
      try {
        const deleted = await deleteNote(app, uuid);
        summary += deleted === false ? " An empty note may have been left behind." : " The empty note was removed.";
      } catch {
        summary += " An empty note may have been left behind.";
      }
    }
    // Clear the "Saving..." status before alerting so it is not left showing behind the dialog.
    setStatus(app, "");
    await alertFailure(app, summary, err);
    return null;
  }
}
