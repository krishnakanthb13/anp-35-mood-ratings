/**
 * @file mood-ratings.js
 * @description Amplenote Plugin: Mood Ratings (anp-35-mood-ratings)
 * Writes a plain JSON report of recent mood ratings, or an AI review of them
 * powered by Gemini (structured output), into a new note tagged
 * `-reports/-mood-ratings`.
 *
 * @author Krishna Kanth B
 */

import { runAiMoodReview } from "./lib/features/aiMoodReview.js";
import { runMoodReport } from "./lib/features/moodReport.js";

const plugin = {
  appOption: {
    Report: runMoodReport,
    "AI Report": runAiMoodReview,
  },
};

export default plugin;
