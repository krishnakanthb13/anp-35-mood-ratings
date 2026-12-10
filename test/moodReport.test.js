import { jest } from "@jest/globals";
import { runMoodReport } from "../lib/features/moodReport.js";

const OLD = { timestamp: 1735689600, rating: 1, note: "old", uuid: "u-old" };
const NEW = { timestamp: 1735776000, rating: 2, note: "new", uuid: "u-new" };

function createMockApp(overrides = {}) {
  return {
    alert: jest.fn().mockResolvedValue(null),
    prompt: jest.fn().mockResolvedValue(["7"]),
    getMoodRatings: jest.fn().mockResolvedValue([OLD, NEW]),
    createNote: jest.fn().mockResolvedValue("note-uuid"),
    insertNoteContent: jest.fn().mockResolvedValue(undefined),
    deleteNote: jest.fn().mockResolvedValue(true),
    navigate: jest.fn().mockResolvedValue(true),
    context: { setStatus: jest.fn() },
    ...overrides,
  };
}

function expectFromWindow(app, days) {
  const from = app.getMoodRatings.mock.calls[0][0];
  const expected = Math.floor(Date.now() / 1000) - days * 86400;
  expect(Math.abs(from - expected)).toBeLessThanOrEqual(2);
}

describe("runMoodReport — Happy Path", () => {
  it("prompts for days, fetches the window, writes a sorted JSON report, and navigates", async () => {
    const app = createMockApp();

    await runMoodReport(app);

    const [message, options] = app.prompt.mock.calls[0];
    expect(message).toContain("Mood Ratings - Report to start with.");
    expect(options.inputs).toEqual([{ label: "Number of Days Prior too?", type: "string", value: 10 }]);

    expectFromWindow(app, 7);

    const [name, tags] = app.createNote.mock.calls[0];
    expect(name).toMatch(/^MR_Report_\d{6}_\d{6}$/);
    expect(tags).toEqual(["-reports/-mood-ratings"]);

    const content = app.insertNoteContent.mock.calls[0][1];
    expect(content).toContain("- Mood Ratings for the Last **7 Days**:");
    expect(content.indexOf("1735776000")).toBeLessThan(content.indexOf("1735689600")); // newest first

    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/note-uuid");
    expect(app.alert).not.toHaveBeenCalled();
  });

  it("passes a bounded window (from and to) to getMoodRatings (regression)", async () => {
    const app = createMockApp();

    await runMoodReport(app);

    const [from, to] = app.getMoodRatings.mock.calls[0];
    expect(to).toBeGreaterThan(from);
    expect(Math.abs(to - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(2);
  });

  it("accepts a single primitive prompt answer", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue("3");

    await runMoodReport(app);

    expectFromWindow(app, 3);
    expect(app.createNote).toHaveBeenCalled();
  });

  it("falls back to 10 days for invalid input instead of NaN arithmetic (regression)", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(["not-a-number"]);

    await runMoodReport(app);

    expectFromWindow(app, 10);
    expect(app.insertNoteContent.mock.calls[0][1]).toContain("**10 Days**");
  });
});

describe("runMoodReport — Edge Cases", () => {
  it("does nothing silently when the prompt is cancelled", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(null);

    await runMoodReport(app);

    expect(app.getMoodRatings).not.toHaveBeenCalled();
    expect(app.createNote).not.toHaveBeenCalled();
    expect(app.alert).not.toHaveBeenCalled();
  });

  it("still writes a report when the window is empty", async () => {
    const app = createMockApp({ getMoodRatings: jest.fn().mockResolvedValue([]) });

    await runMoodReport(app);

    expect(app.insertNoteContent.mock.calls[0][1]).toContain("[]");
    expect(app.navigate).toHaveBeenCalled();
  });
});

describe("runMoodReport — Error Handling", () => {
  it("reports a throwing prompt instead of rejecting", async () => {
    const app = createMockApp({ prompt: jest.fn().mockRejectedValue(new Error("prompt failed")) });

    await expect(runMoodReport(app)).resolves.toBeUndefined();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not read your report options.");
    expect(app.getMoodRatings).not.toHaveBeenCalled();
  });

  it("reports a fetch failure with sanitized detail and clears the status", async () => {
    const app = createMockApp({ getMoodRatings: jest.fn().mockRejectedValue(new Error("boom\n# injected")) });

    await runMoodReport(app);

    const [message] = app.alert.mock.calls.at(-1);
    expect(message).toContain("Could not fetch your mood ratings.");
    expect(message).toContain("boom # injected");
    expect(message).not.toContain("\n# injected");
    expect(app.createNote).not.toHaveBeenCalled();
    expect(app.context.setStatus.mock.calls.at(-1)[0]).toBe("");
  });

  it("deletes the half-written note when inserting the report fails", async () => {
    const app = createMockApp();
    app.insertNoteContent.mockRejectedValue(new Error("write failed"));

    await runMoodReport(app);

    expect(app.deleteNote).toHaveBeenCalledWith({ uuid: "note-uuid" });
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not write the report into the new note (note-uuid).");
    expect(app.alert.mock.calls.at(-1)[0]).toContain("The empty note was removed.");
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("clears the saving status before alerting on insert failure (regression)", async () => {
    const app = createMockApp();
    app.insertNoteContent.mockRejectedValue(new Error("write failed"));

    await runMoodReport(app);

    const alertOrder = app.alert.mock.invocationCallOrder.at(-1);
    const clearedBeforeAlert = app.context.setStatus.mock.calls.some(
      (call, index) => call[0] === "" && app.context.setStatus.mock.invocationCallOrder[index] < alertOrder,
    );
    expect(clearedBeforeAlert).toBe(true);
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not write the report into the new note (note-uuid).");
  });

  it("reports a creation failure distinctly without cleanup", async () => {
    const app = createMockApp({ createNote: jest.fn().mockRejectedValue(new Error("quota")) });

    await runMoodReport(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not create the mood ratings report note.");
    expect(app.insertNoteContent).not.toHaveBeenCalled();
    expect(app.deleteNote).not.toHaveBeenCalled();
  });

  it("reports navigation failure as saved-but-not-opened", async () => {
    const app = createMockApp({ navigate: jest.fn().mockRejectedValue(new Error("offline")) });

    await runMoodReport(app);

    expect(app.insertNoteContent).toHaveBeenCalled();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Report saved, but the note could not be opened.");
  });

  it("reports a navigation rejected with false as saved-but-not-opened (regression)", async () => {
    const app = createMockApp({ navigate: jest.fn().mockResolvedValue(false) });

    await runMoodReport(app);

    expect(app.insertNoteContent).toHaveBeenCalled();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Report saved, but the note could not be opened.");
  });
});
