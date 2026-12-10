/**
 * @file moodReport.js
 * @description Plain mood ratings report: prompts for the number of days, fetches
 * the ratings in that window, and writes them as JSON into a new note.
 */

import {
  alertFailure,
  createNote,
  deleteNote,
  getMoodRatings,
  insertNoteContent,
  openNote,
  prompt,
  setStatus,
} from "../api/index.js";
import { DEFAULT_NUMBER_OF_DAYS, REPORT_PROMPT, REPORT_TITLE_PREFIX, TAG_MOOD_REPORTS } from "../constants.js";
import { normalizePromptResult, parseNumberOfDays } from "../utils/coerce.js";
import { buildReportTitle, fromTimestampSeconds } from "../utils/datetime.js";
import { renderPlainReport } from "../utils/markdown.js";
import { sortByTimestampDesc } from "../utils/moodRatings.js";

/**
 * Writes the mood ratings of the last N days as a JSON report note under
 * `-reports/-mood-ratings`.
 *
 * @param {object} app - Amplenote API object.
 * @returns {Promise<void>}
 */
export async function runMoodReport(app) {
  const inputs = [{ label: "Number of Days Prior too?", type: "string", value: DEFAULT_NUMBER_OF_DAYS }];

  let result;
  try {
    result = await prompt(app, REPORT_PROMPT, { inputs });
  } catch (err) {
    await alertFailure(app, "Could not read your report options.", err);
    return;
  }

  const values = normalizePromptResult(result, inputs);
  if (!values) return;

  const numberOfDays = parseNumberOfDays(values[0], DEFAULT_NUMBER_OF_DAYS);

  setStatus(app, "Building your mood ratings report…");

  let moodRatings;
  try {
    moodRatings = sortByTimestampDesc(await getMoodRatings(app, fromTimestampSeconds(numberOfDays)));
  } catch (err) {
    setStatus(app, "");
    await alertFailure(app, "Could not fetch your mood ratings.", err);
    return;
  }

  const title = buildReportTitle(REPORT_TITLE_PREFIX);
  const markdown = renderPlainReport(moodRatings, numberOfDays);

  setStatus(app, "Saving your mood ratings report…");

  let uuid;
  try {
    uuid = await createNote(app, title, [TAG_MOOD_REPORTS]);
    await insertNoteContent(app, uuid, markdown);
  } catch (err) {
    setStatus(app, "");
    let summary = "Could not create the mood ratings report note.";
    if (uuid) {
      summary = `Could not write the report into the new note (${uuid}).`;
      try {
        const deleted = await deleteNote(app, uuid);
        summary += deleted === false ? " An empty note may have been left behind." : " The empty note was removed.";
      } catch {
        summary += " An empty note may have been left behind.";
      }
    }
    await alertFailure(app, summary, err);
    return;
  }

  setStatus(app, "");

  try {
    await openNote(app, uuid);
  } catch (err) {
    await alertFailure(app, "Report saved, but the note could not be opened.", err);
  }
}
