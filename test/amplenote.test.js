import { jest } from "@jest/globals";
import {
  alert,
  alertFailure,
  createNote,
  deleteNote,
  getApiKey,
  getMoodRatings,
  insertNoteContent,
  openNote,
  prompt,
  requireApiKey,
  setStatus,
  splitContentChunks,
} from "../lib/api/amplenote.js";
import { NOTE_CONTENT_CHUNK_SIZE } from "../lib/constants.js";

function createMockApp(overrides = {}) {
  return {
    settings: { "Gemini API Key": "test-key" },
    alert: jest.fn().mockResolvedValue(null),
    prompt: jest.fn().mockResolvedValue(null),
    getMoodRatings: jest.fn().mockResolvedValue([]),
    createNote: jest.fn().mockResolvedValue("note-uuid"),
    insertNoteContent: jest.fn().mockResolvedValue(undefined),
    deleteNote: jest.fn().mockResolvedValue(true),
    navigate: jest.fn().mockResolvedValue(true),
    context: { setStatus: jest.fn() },
    ...overrides,
  };
}

describe("getApiKey — Happy Path", () => {
  it("returns the trimmed configured key", () => {
    expect(getApiKey(createMockApp({ settings: { "Gemini API Key": "  abc123  " } }))).toBe("abc123");
  });
});

describe("getApiKey — Edge Cases / Regression", () => {
  it("returns empty string for non-string settings instead of throwing (regression)", () => {
    for (const value of [42, null, {}, [], true]) {
      expect(getApiKey(createMockApp({ settings: { "Gemini API Key": value } }))).toBe("");
    }
  });

  it("returns empty string when settings are missing entirely", () => {
    expect(getApiKey({})).toBe("");
    expect(getApiKey({ settings: {} })).toBe("");
    expect(getApiKey(null)).toBe("");
  });
});

describe("requireApiKey — Happy Path", () => {
  it("returns the key without alerting when configured", async () => {
    const app = createMockApp();
    await expect(requireApiKey(app)).resolves.toBe("test-key");
    expect(app.alert).not.toHaveBeenCalled();
  });
});

describe("requireApiKey — Error Handling", () => {
  it("alerts once with the plugin preface and returns null when missing", async () => {
    const app = createMockApp({ settings: {} });
    await expect(requireApiKey(app)).resolves.toBeNull();
    expect(app.alert).toHaveBeenCalledTimes(1);
    expect(app.alert.mock.calls[0][0]).toContain("No Gemini API key found");
    expect(app.alert.mock.calls[0][1]).toEqual({ preface: "Mood Ratings" });
  });
});

describe("alert / prompt / getMoodRatings / createNote — delegation", () => {
  it("forwards alert message and options", async () => {
    const app = createMockApp();
    await alert(app, "hello", { preface: "Mood Ratings" });
    expect(app.alert).toHaveBeenCalledWith("hello", { preface: "Mood Ratings" });
  });

  it("defaults alert options to an empty object", async () => {
    const app = createMockApp();
    await alert(app, "hello");
    expect(app.alert).toHaveBeenCalledWith("hello", {});
  });

  it("forwards prompt message and options and returns the result", async () => {
    const app = createMockApp();
    app.prompt.mockResolvedValue(["7"]);
    await expect(prompt(app, "msg", { inputs: [] })).resolves.toEqual(["7"]);
    expect(app.prompt).toHaveBeenCalledWith("msg", { inputs: [] });
  });

  it("forwards the from timestamp to getMoodRatings", async () => {
    const app = createMockApp();
    app.getMoodRatings.mockResolvedValue([{ rating: 1 }]);
    await expect(getMoodRatings(app, 1735689600)).resolves.toEqual([{ rating: 1 }]);
    expect(app.getMoodRatings).toHaveBeenCalledWith(1735689600);
  });

  it("forwards the optional to bound when provided (regression)", async () => {
    const app = createMockApp();
    await getMoodRatings(app, 1735689600, 1735776000);
    expect(app.getMoodRatings).toHaveBeenCalledWith(1735689600, 1735776000);
  });

  it("forwards name and tags to createNote", async () => {
    const app = createMockApp();
    await expect(createNote(app, "Title", ["-reports/-mood-ratings"])).resolves.toBe("note-uuid");
    expect(app.createNote).toHaveBeenCalledWith("Title", ["-reports/-mood-ratings"]);
  });

  it("throws a clear error when an app method is unavailable", async () => {
    await expect(alert({}, "hi")).rejects.toThrow('Amplenote API method "app.alert" is unavailable.');
  });
});

describe("alertFailure — Regression (upstream text sanitized and capped)", () => {
  it("collapses newlines in the upstream message before alerting", async () => {
    const app = createMockApp();
    await alertFailure(app, "Failed.", new Error("boom\n# injected"));
    const [message, options] = app.alert.mock.calls[0];
    expect(message).toContain("Failed.\n\nboom # injected");
    expect(message).not.toContain("\n# injected");
    expect(options).toEqual({ preface: "Mood Ratings" });
  });

  it("caps very long upstream messages", async () => {
    const app = createMockApp();
    await alertFailure(app, "Failed.", new Error("x".repeat(900)));
    const detail = app.alert.mock.calls[0][0].split("\n\n")[1];
    expect(detail.length).toBeLessThanOrEqual(300);
  });

  it("omits the detail block when the error has no usable message", async () => {
    const app = createMockApp();
    await alertFailure(app, "Failed.", {});
    expect(app.alert.mock.calls[0][0]).toBe("Failed.");
  });
});

describe("setStatus — Happy Path / Edge Cases", () => {
  it("calls context.setStatus when available", () => {
    const app = createMockApp();
    setStatus(app, "Working…");
    expect(app.context.setStatus).toHaveBeenCalledWith("Working…");
  });

  it("is a no-op without a context or setStatus function", () => {
    expect(() => setStatus({}, "x")).not.toThrow();
    expect(() => setStatus({ context: {} }, "x")).not.toThrow();
    expect(() => setStatus(null, "x")).not.toThrow();
  });

  it("swallows errors from a throwing setStatus (cosmetic only)", () => {
    const app = createMockApp({
      context: {
        setStatus: () => {
          throw new Error("ui gone");
        },
      },
    });
    expect(() => setStatus(app, "x")).not.toThrow();
  });
});

describe("insertNoteContent / deleteNote / openNote — uuid validation (regression)", () => {
  it("throws for empty or non-string uuids instead of calling the API", async () => {
    const app = createMockApp();
    for (const bad of ["", "   ", null, undefined, 42]) {
      await expect(insertNoteContent(app, bad, "x")).rejects.toThrow(/missing target note UUID/);
      await expect(deleteNote(app, bad)).rejects.toThrow(/missing target note UUID/);
      await expect(openNote(app, bad)).rejects.toThrow(/missing target note UUID/);
    }
    expect(app.insertNoteContent).not.toHaveBeenCalled();
    expect(app.deleteNote).not.toHaveBeenCalled();
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("inserts with handle, content, and atEnd option for valid uuids", async () => {
    const app = createMockApp();
    await insertNoteContent(app, "note-uuid", "content");
    expect(app.insertNoteContent).toHaveBeenCalledWith({ uuid: "note-uuid" }, "content", { atEnd: true });
  });

  it("deletes by handle for valid uuids", async () => {
    const app = createMockApp();
    await deleteNote(app, "note-uuid");
    expect(app.deleteNote).toHaveBeenCalledWith({ uuid: "note-uuid" });
  });

  it("navigates to the encoded note URL for valid uuids", async () => {
    const app = createMockApp();
    await openNote(app, "a/b c");
    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/a%2Fb%20c");
  });
});

describe("openNote — navigation result (regression)", () => {
  it("throws when the host rejects navigation with false instead of throwing", async () => {
    const app = createMockApp({ navigate: jest.fn().mockResolvedValue(false) });
    await expect(openNote(app, "note-uuid")).rejects.toThrow(/rejected by the host/);
  });

  it("resolves when the host confirms navigation", async () => {
    const app = createMockApp({ navigate: jest.fn().mockResolvedValue(true) });
    await expect(openNote(app, "note-uuid")).resolves.toBeUndefined();
  });
});

describe("insertNoteContent — chunking (regression: 100k limit)", () => {
  it("splits oversized content into multiple appends that concatenate exactly", async () => {
    const app = createMockApp();
    const content = "a".repeat(NOTE_CONTENT_CHUNK_SIZE + 25);

    await insertNoteContent(app, "note-uuid", content);

    expect(app.insertNoteContent).toHaveBeenCalledTimes(2);
    const chunks = app.insertNoteContent.mock.calls.map(([, chunk]) => chunk);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(NOTE_CONTENT_CHUNK_SIZE);
    expect(chunks.join("")).toBe(content);
  });

  it("does not split a surrogate pair across chunks", () => {
    const content = "😀".repeat(10);
    const chunks = splitContentChunks(content, 5);
    expect(chunks.every((chunk) => chunk.length <= 5)).toBe(true);
    expect(chunks.join("")).toBe(content);
    expect(chunks.join("")).not.toContain("�");
  });

  it("passes small content through in a single call", async () => {
    const app = createMockApp();
    await insertNoteContent(app, "note-uuid", "small");
    expect(app.insertNoteContent).toHaveBeenCalledTimes(1);
  });
});
