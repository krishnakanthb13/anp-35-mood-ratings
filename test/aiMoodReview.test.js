import { jest } from "@jest/globals";
import { runAiMoodReview } from "../lib/features/aiMoodReview.js";
import { DEFAULT_GEMINI_MODEL } from "../lib/constants.js";

const RATINGS = [
  { timestamp: 1735776000, rating: 2, note: "personal journal text", uuid: "u-new" },
  { timestamp: 1735689600, rating: -1, note: "rough morning", uuid: "u-old" },
];

function createMockApp(overrides = {}) {
  return {
    settings: { "Gemini API Key": "test-key" },
    alert: jest.fn().mockResolvedValue(null),
    prompt: jest.fn().mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "simple", true, false]),
    getMoodRatings: jest.fn().mockResolvedValue(RATINGS),
    createNote: jest.fn().mockResolvedValue("note-uuid"),
    insertNoteContent: jest.fn().mockResolvedValue(undefined),
    deleteNote: jest.fn().mockResolvedValue(true),
    navigate: jest.fn().mockResolvedValue(true),
    context: { setStatus: jest.fn() },
    ...overrides,
  };
}

function mockGeminiJson(payload) {
  return jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }),
  });
}

const SIMPLE_FIELDS = { summary: "A calm period overall.", trends: [], takeaways: [], perRating: [] };
const COMPREHENSIVE_FIELDS = {
  summary: "A mixed week.",
  trends: ["Mornings improved."],
  takeaways: ["Keep the sleep routine."],
  perRating: [],
};

describe("runAiMoodReview", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("offers model, days, report-style, and data-sharing inputs in order", () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();
    return runAiMoodReview(app).then(() => {
      const [, options] = app.prompt.mock.calls[0];
      expect(options.inputs.map((i) => i.type)).toEqual(["select", "string", "select", "checkbox", "checkbox"]);
      const labels = options.inputs.map((i) => i.label).join(" | ");
      expect(labels).toContain("I agree to send my mood ratings to Google Gemini (required)");
      expect(labels).toContain("Also include my mood note text (personal — gives the AI more context)");
      expect(options.inputs[2].label).toBe("Review style");
      expect(options.inputs[2].value).toBe("perRating");
      expect(options.inputs[2].options.map((o) => o.value)).toEqual([
        "perRating",
        "comprehensive",
        "simple",
        "comprehensiveSimple",
      ]);
      const modelValues = options.inputs[0].options.map((o) => o.value);
      expect(modelValues).not.toContain("gemini-2.5-flash-lite");
      expect(modelValues).toContain(DEFAULT_GEMINI_MODEL);
    });
  });

  it("warns and stops without prompting when no API key is configured", async () => {
    const app = createMockApp({ settings: {} });

    await runAiMoodReview(app);

    expect(app.prompt).not.toHaveBeenCalled();
    expect(app.getMoodRatings).not.toHaveBeenCalled();
    expect(app.alert.mock.calls[0][0]).toContain("No Gemini API key found");
  });

  it("reports a throwing prompt instead of rejecting", async () => {
    const app = createMockApp({ prompt: jest.fn().mockRejectedValue(new Error("prompt failed")) });

    await expect(runAiMoodReview(app)).resolves.toBeUndefined();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not read your review options.");
    expect(app.getMoodRatings).not.toHaveBeenCalled();
  });

  it("alerts the cancellation message when the prompt is cancelled", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(null);

    await runAiMoodReview(app);

    expect(app.alert).toHaveBeenLastCalledWith("Operation has been cancelled. Tata! Bye Bye! Cya!", {
      preface: "Mood Ratings",
    });
    expect(app.getMoodRatings).not.toHaveBeenCalled();
  });
});

describe("runAiMoodReview — Regression (security fix: consent gate + minimization)", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("sends nothing when consent is unchecked — ratings are not even fetched", async () => {
    global.fetch = jest.fn();
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "simple", false, false]);

    await runAiMoodReview(app);

    expect(app.alert).toHaveBeenLastCalledWith("Operation cancelled. Your mood ratings were not sent to Gemini.", {
      preface: "Mood Ratings",
    });
    expect(app.getMoodRatings).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(app.createNote).not.toHaveBeenCalled();
  });

  it("excludes note text from the Gemini payload by default", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();

    await runAiMoodReview(app);

    const promptText = JSON.parse(global.fetch.mock.calls[0][1].body).contents[0].parts[0].text;
    expect(promptText).not.toContain("personal journal text");
    expect(promptText).toContain('"note":""');
    expect(promptText).toContain('"rating":2');
  });

  it("includes sanitized note text only when the opt-in is checked", async () => {
    global.fetch = mockGeminiJson(COMPREHENSIVE_FIELDS);
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "comprehensive", true, true]);

    await runAiMoodReview(app);

    const promptText = JSON.parse(global.fetch.mock.calls[0][1].body).contents[0].parts[0].text;
    expect(promptText).toContain("personal journal text");
    expect(app.insertNoteContent.mock.calls[0][1]).toContain("> Include Mood Note Text: true.");
  });
});

describe("runAiMoodReview — Happy Path", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("writes the simple review with provenance footer, navigates, and confirms", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();

    await runAiMoodReview(app);

    const [name, tags] = app.createNote.mock.calls[0];
    expect(name).toMatch(/^MR_AI_Review_\d{6}_\d{6}$/);
    expect(tags).toEqual(["-reports/-mood-ratings"]);

    const content = app.insertNoteContent.mock.calls[0][1];
    expect(content).toContain("A calm period overall.");
    expect(content).toContain("> Review Style: simple.");
    expect(content).toContain("> Include Mood Note Text: false.");
    expect(content).toContain("> Model: gemini-3.1-flash-lite.");
    expect(content).toContain("> Data Range: For the Last 10 Days.");

    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/note-uuid");
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Operation has been Completed.");
  });

  it("renders comprehensive sections when the comprehensive box is checked", async () => {
    global.fetch = mockGeminiJson(COMPREHENSIVE_FIELDS);
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "comprehensive", true, false]);

    await runAiMoodReview(app);

    const content = app.insertNoteContent.mock.calls[0][1];
    expect(content).toContain("### Summary\n\nA mixed week.");
    expect(content).toContain("### Trends\n\n- Mornings improved.");
    expect(content).toContain("### Takeaways\n\n- Keep the sleep routine.");
    expect(content).toContain("> Review Style: comprehensive.");
  });

  it("requests structured JSON output from Gemini", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();

    await runAiMoodReview(app);

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseSchema.required).toEqual(["summary", "trends", "takeaways", "perRating"]);
  });
});

describe("runAiMoodReview — Edge Cases", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("alerts and sends nothing when the window has no ratings", async () => {
    global.fetch = jest.fn();
    const app = createMockApp({ getMoodRatings: jest.fn().mockResolvedValue([]) });

    await runAiMoodReview(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("No mood ratings found in the last 10 days.");
    expect(global.fetch).not.toHaveBeenCalled();
    expect(app.createNote).not.toHaveBeenCalled();
  });

  it("falls back to 10 days for invalid day input", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "abc", "simple", true, false]);

    await runAiMoodReview(app);

    const from = app.getMoodRatings.mock.calls[0][0];
    const expected = Math.floor(Date.now() / 1000) - 10 * 86400;
    expect(Math.abs(from - expected)).toBeLessThanOrEqual(2);
  });
});

describe("runAiMoodReview — Error Handling", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reports a ratings fetch failure without calling Gemini", async () => {
    global.fetch = jest.fn();
    const app = createMockApp({ getMoodRatings: jest.fn().mockRejectedValue(new Error("offline")) });

    await runAiMoodReview(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("Could not fetch your mood ratings.");
    expect(global.fetch).not.toHaveBeenCalled();
    expect(app.createNote).not.toHaveBeenCalled();
  });

  it("reports a Gemini failure without creating a note", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => null },
      json: async () => ({ error: { message: "API key expired" } }),
    });
    const app = createMockApp();

    await runAiMoodReview(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("Mood ratings review failed.");
    expect(app.alert.mock.calls.at(-1)[0]).toContain("rejected the API key");
    expect(app.createNote).not.toHaveBeenCalled();
  });

  it("deletes the half-written note when inserting the review fails", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();
    app.insertNoteContent.mockRejectedValue(new Error("write failed\n# injected"));

    await runAiMoodReview(app);

    expect(app.deleteNote).toHaveBeenCalledWith({ uuid: "note-uuid" });
    const [message] = app.alert.mock.calls.at(-1);
    expect(message).toContain("Could not write the review into the new note (note-uuid).");
    expect(message).toContain("The empty note was removed.");
    expect(message).not.toContain("\n# injected");
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("reports navigation failure as saved instead of losing the review", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp({ navigate: jest.fn().mockRejectedValue(new Error("offline")) });

    await runAiMoodReview(app);

    expect(app.insertNoteContent).toHaveBeenCalled();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Review saved, but the note could not be opened.");
  });
});

describe("runAiMoodReview — Regression (audit fixes)", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("fails closed when the consent value is an unrecognized string", async () => {
    global.fetch = jest.fn();
    const app = createMockApp();
    app.prompt.mockResolvedValue([
      DEFAULT_GEMINI_MODEL,
      "10",
      "simple",
      "I agree to send my mood ratings to Google Gemini (required)",
      false,
    ]);

    await runAiMoodReview(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("were not sent to Gemini");
    expect(app.getMoodRatings).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("requires per-rating observations in per-rating mode even when a summary exists", async () => {
    global.fetch = mockGeminiJson({ summary: "Has a summary", trends: [], takeaways: [], perRating: [] });
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "perRating", true, false]);

    await runAiMoodReview(app);

    expect(app.alert.mock.calls.at(-1)[0]).toContain("Mood ratings review failed.");
    expect(app.alert.mock.calls.at(-1)[0]).toContain("empty mood review");
    expect(app.createNote).not.toHaveBeenCalled();
  });

  it("accepts per-rating mode when observations exist but the summary is empty", async () => {
    global.fetch = mockGeminiJson({
      summary: "",
      trends: [],
      takeaways: [],
      perRating: [
        { index: 0, observation: "First" },
        { index: 1, observation: "Second" },
      ],
    });
    const app = createMockApp();
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "perRating", true, false]);

    await runAiMoodReview(app);

    expect(app.createNote).toHaveBeenCalled();
    expect(app.insertNoteContent.mock.calls[0][1]).toContain("First");
  });

  it("falls back to the default model when the host returns an unexpected id", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();
    app.prompt.mockResolvedValue(["totally-bogus-model", "10", "simple", true, false]);

    await runAiMoodReview(app);

    const url = global.fetch.mock.calls[0][0];
    expect(url).toContain(`${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect(url).not.toContain("totally-bogus-model");
  });

  it("scales the output-token budget for per-rating reviews", async () => {
    const many = Array.from({ length: 40 }, (_, index) => ({
      timestamp: 1735689600 + index,
      rating: 1,
      note: "",
      uuid: `u-${index}`,
    }));
    global.fetch = mockGeminiJson({
      summary: "ok",
      trends: [],
      takeaways: [],
      perRating: [{ index: 0, observation: "ok" }],
    });
    const app = createMockApp({ getMoodRatings: jest.fn().mockResolvedValue(many) });
    app.prompt.mockResolvedValue([DEFAULT_GEMINI_MODEL, "10", "perRating", true, false]);

    await runAiMoodReview(app);

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThan(4096);
    expect(body.generationConfig.maxOutputTokens).toBeLessThanOrEqual(8192);
  });

  it("passes a bounded window (from and to) to getMoodRatings", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp();

    await runAiMoodReview(app);

    const [from, to] = app.getMoodRatings.mock.calls[0];
    expect(to).toBeGreaterThan(from);
    expect(Math.abs(to - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(2);
  });

  it("reports a navigation rejected with false as saved, not completed", async () => {
    global.fetch = mockGeminiJson(SIMPLE_FIELDS);
    const app = createMockApp({ navigate: jest.fn().mockResolvedValue(false) });

    await runAiMoodReview(app);

    expect(app.insertNoteContent).toHaveBeenCalled();
    expect(app.alert.mock.calls.at(-1)[0]).toContain("Review saved, but the note could not be opened.");
    expect(app.alert.mock.calls.at(-1)[0]).not.toContain("Operation has been Completed");
  });
});
