/**
 * @file aiMoodReview.js
 * @description AI mood ratings review: prompts for a model, the number of days,
 * and the report style, sends the ratings to Gemini as structured data, then
 * writes the structured review into a new note.
 */

import {
  PLUGIN_NAME,
  alert,
  alertFailure,
  generateStructuredFields,
  getMoodRatings,
  openNote,
  prompt,
  requireApiKey,
  setStatus,
} from "../api/index.js";
import {
  AI_DISCLAIMER,
  AI_REVIEW_TITLE_PREFIX,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_NUMBER_OF_DAYS,
  GEMINI_FLASH_LITE_CHAIN,
  GEMINI_MAX_OUTPUT_TOKENS,
  GEMINI_MAX_OUTPUT_TOKENS_CEILING,
  GEMINI_PER_RATING_TOKEN_ESTIMATE,
  MOOD_REVIEW_FIELDS,
  MOOD_REVIEW_SCHEMA,
  REVIEW_MODE_OPTIONS,
  REVIEW_MODES,
  buildModelOptions,
  buildMoodReviewPrompt,
  normalizeModel,
  normalizeReviewMode,
} from "../constants.js";
import { normalizePromptResult, parseNumberOfDays, toBoolean } from "../utils/coerce.js";
import { buildReportTitle, currentTimestampSeconds, fromTimestampSeconds } from "../utils/datetime.js";
import { buildAiReviewNoteMarkdown, renderAiReview } from "../utils/markdown.js";
import { sortByTimestampDesc, toAiPayload } from "../utils/moodRatings.js";
import { saveReportNote } from "./reportNote.js";

/**
 * Collects the model, days window, report-style, and data-sharing choices from the user.
 *
 * @param {object} app - Amplenote API object.
 * @returns {Promise<object|null>} - The choices, or null when cancelled.
 */
async function collectOptions(app) {
  const inputs = [
    {
      label: "Gemini Model variants",
      type: "select",
      options: buildModelOptions(),
      value: DEFAULT_GEMINI_MODEL,
    },
    { label: "Number of Days Prior too?", type: "string", value: DEFAULT_NUMBER_OF_DAYS },
    {
      label: "Review style",
      type: "select",
      options: REVIEW_MODE_OPTIONS,
      value: REVIEW_MODES.PER_RATING,
    },
    { label: "I agree to send my mood ratings to Google Gemini (required)", type: "checkbox" },
    { label: "Also include my mood note text (personal — gives the AI more context)", type: "checkbox" },
  ];
  const result = await prompt(app, AI_DISCLAIMER, { inputs });
  const values = normalizePromptResult(result, inputs);
  if (!values) return null;

  // Values are positional; `normalizePromptResult` also supports label-keyed object results.
  const [model, days, reviewStyle, consentToSend, includeNoteText] = values;

  return {
    model: normalizeModel(model),
    numberOfDays: parseNumberOfDays(days, DEFAULT_NUMBER_OF_DAYS),
    mode: normalizeReviewMode(reviewStyle),
    consentToSend: toBoolean(consentToSend),
    includeNoteText: toBoolean(includeNoteText),
  };
}

/**
 * Chooses the output-token budget. Per-rating reviews scale with the number of
 * entries so a long window does not truncate before every observation is written.
 *
 * @param {string} mode - One of `REVIEW_MODES`.
 * @param {number} count - Number of mood ratings in the payload.
 * @returns {number} - Output token budget.
 */
function outputTokenBudget(mode, count) {
  if (mode !== REVIEW_MODES.PER_RATING) return GEMINI_MAX_OUTPUT_TOKENS;
  const estimate = 512 + Math.max(0, count) * GEMINI_PER_RATING_TOKEN_ESTIMATE;
  return Math.min(GEMINI_MAX_OUTPUT_TOKENS_CEILING, Math.max(GEMINI_MAX_OUTPUT_TOKENS, estimate));
}

/**
 * Reviews the mood ratings of the last N days with Gemini and writes the review
 * into a new note under `-reports/-mood-ratings`.
 *
 * @param {object} app - Amplenote API object.
 * @returns {Promise<void>}
 */
export async function runAiMoodReview(app) {
  const apiKey = await requireApiKey(app);
  if (!apiKey) return;

  let options;
  try {
    options = await collectOptions(app);
  } catch (err) {
    await alertFailure(app, "Could not read your review options.", err);
    return;
  }

  if (!options) {
    await alert(app, "Operation has been cancelled. Tata! Bye Bye! Cya!", { preface: PLUGIN_NAME });
    return;
  }

  if (!options.consentToSend) {
    await alert(app, "Operation cancelled. Your mood ratings were not sent to Gemini.", { preface: PLUGIN_NAME });
    return;
  }

  setStatus(app, "Generating your mood ratings review…");

  let moodRatings;
  try {
    const nowMs = Date.now();
    moodRatings = sortByTimestampDesc(
      await getMoodRatings(app, fromTimestampSeconds(options.numberOfDays, nowMs), currentTimestampSeconds(nowMs)),
    );
  } catch (err) {
    setStatus(app, "");
    await alertFailure(app, "Could not fetch your mood ratings.", err);
    return;
  }

  if (!moodRatings.length) {
    setStatus(app, "");
    await alert(app, `No mood ratings found in the last ${options.numberOfDays} days. Try a larger range.`, {
      preface: PLUGIN_NAME,
    });
    return;
  }

  const ratingsJson = JSON.stringify(toAiPayload(moodRatings, options.includeNoteText));

  let fields;
  let modelUsed = options.model;
  try {
    // The user's model choice goes first, then the Flash Lite backups.
    const models = [options.model, ...GEMINI_FLASH_LITE_CHAIN.filter((modelId) => modelId !== options.model)];

    fields = await generateStructuredFields({
      apiKey,
      models,
      maxOutputTokens: outputTokenBudget(options.mode, moodRatings.length),
      fields: MOOD_REVIEW_FIELDS,
      responseSchema: MOOD_REVIEW_SCHEMA,
      requiredField: options.mode === REVIEW_MODES.PER_RATING ? "perRating" : "summary",
      prompt: buildMoodReviewPrompt({ mode: options.mode, ratingsJson, count: moodRatings.length }),
      onModelUsed: (used) => {
        modelUsed = used;
      },
    });
  } catch (err) {
    setStatus(app, "");
    await alertFailure(app, "Mood ratings review failed.", err);
    return;
  }

  const modelLabel = modelUsed !== options.model ? `${modelUsed} (fallback from ${options.model})` : modelUsed;
  const title = buildReportTitle(AI_REVIEW_TITLE_PREFIX);
  const markdown = buildAiReviewNoteMarkdown(renderAiReview({ fields, ratings: moodRatings, mode: options.mode }), {
    ratingsJson,
    title,
    numberOfDays: options.numberOfDays,
    reviewStyle: options.mode,
    includeNoteText: options.includeNoteText,
    model: modelLabel,
  });

  setStatus(app, "Saving your mood ratings review…");

  const uuid = await saveReportNote(app, { title, markdown, noun: "review" });
  setStatus(app, "");
  if (!uuid) return;

  try {
    await openNote(app, uuid);
  } catch (err) {
    await alertFailure(app, "Review saved, but the note could not be opened.", err);
    return;
  }

  await alert(app, "Operation has been Completed. You can start with your Mood Ratings Reviews - Gemini AI.", {
    preface: PLUGIN_NAME,
  });
}
