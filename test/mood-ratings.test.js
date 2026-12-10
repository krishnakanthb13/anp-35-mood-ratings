import { jest } from "@jest/globals";
import plugin from "../mood-ratings.js";
import { runAiMoodReview } from "../lib/features/aiMoodReview.js";
import { runMoodReport } from "../lib/features/moodReport.js";

function createMockApp(overrides = {}) {
  return {
    settings: { "Gemini API Key": "test-key" },
    alert: jest.fn().mockResolvedValue(null),
    prompt: jest.fn().mockResolvedValue(null),
    getMoodRatings: jest.fn().mockResolvedValue([{ timestamp: 1735689600, rating: 1, note: "n", uuid: "u" }]),
    createNote: jest.fn().mockResolvedValue("note-uuid"),
    insertNoteContent: jest.fn().mockResolvedValue(undefined),
    deleteNote: jest.fn().mockResolvedValue(true),
    navigate: jest.fn().mockResolvedValue(true),
    context: { setStatus: jest.fn() },
    ...overrides,
  };
}

describe("mood-ratings.js plugin entry point", () => {
  it("registers exactly the Report and AI Report appOptions", () => {
    expect(Object.keys(plugin.appOption)).toEqual(["Report", "AI Report"]);
    expect(plugin.insertText).toBeUndefined();
  });

  it("wires Report to the plain report flow and AI Report to the AI review flow", () => {
    expect(plugin.appOption["Report"]).toBe(runMoodReport);
    expect(plugin.appOption["AI Report"]).toBe(runAiMoodReview);
  });

  it("runs the plain report end-to-end through the entry point", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(["5"]);

    await plugin.appOption["Report"](app);

    expect(app.createNote.mock.calls[0][0]).toMatch(/^MR_Report_\d{6}_\d{6}$/);
    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/note-uuid");
  });

  it("blocks the AI flow at the entry point when consent is unchecked (regression)", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(["gemini-3.1-flash-lite", "10", "perRating", false, false]);

    await plugin.appOption["AI Report"](app);

    expect(app.getMoodRatings).not.toHaveBeenCalled();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("were not sent to Gemini");
  });
});
