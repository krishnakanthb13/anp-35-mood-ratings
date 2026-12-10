/**
 * @file moodReport.js
 * @description Plain mood ratings report: prompts for the number of days, fetches
 * the ratings in that window, and writes them as JSON into a new note.
 */

import { alertFailure, getMoodRatings, openNote, prompt, setStatus } from "../api/index.js";
import { DEFAULT_NUMBER_OF_DAYS, REPORT_PROMPT, REPORT_TITLE_PREFIX } from "../constants.js";
import { normalizePromptResult, parseNumberOfDays } from "../utils/coerce.js";
import { buildReportTitle, currentTimestampSeconds, fromTimestampSeconds } from "../utils/datetime.js";
import { renderPlainReport } from "../utils/markdown.js";
import { sortByTimestampDesc } from "../utils/moodRatings.js";
import { saveReportNote } from "./reportNote.js";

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
    const nowMs = Date.now();
    moodRatings = sortByTimestampDesc(
      await getMoodRatings(app, fromTimestampSeconds(numberOfDays, nowMs), currentTimestampSeconds(nowMs)),
    );
  } catch (err) {
    setStatus(app, "");
    await alertFailure(app, "Could not fetch your mood ratings.", err);
    return;
  }

  const title = buildReportTitle(REPORT_TITLE_PREFIX);
  const markdown = renderPlainReport(moodRatings, numberOfDays);

  setStatus(app, "Saving your mood ratings report…");

  const uuid = await saveReportNote(app, { title, markdown, noun: "report" });
  setStatus(app, "");
  if (!uuid) return;

  try {
    await openNote(app, uuid);
  } catch (err) {
    await alertFailure(app, "Report saved, but the note could not be opened.", err);
  }
}
