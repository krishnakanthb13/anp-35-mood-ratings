import { formatRatingTimestamp, sortByTimestampDesc, toAiPayload } from "../lib/utils/moodRatings.js";

const entry = (timestamp, rating = 1, note = "") => ({ timestamp, rating, note, uuid: `uuid-${timestamp}` });

describe("sortByTimestampDesc — Happy Path", () => {
  it("sorts newest first", () => {
    const sorted = sortByTimestampDesc([entry(100), entry(300), entry(200)]);
    expect(sorted.map((r) => r.timestamp)).toEqual([300, 200, 100]);
  });

  it("does not mutate the input array", () => {
    const input = [entry(100), entry(300)];
    sortByTimestampDesc(input);
    expect(input.map((r) => r.timestamp)).toEqual([100, 300]);
  });
});

describe("sortByTimestampDesc — Edge Cases", () => {
  it("returns an empty array for non-array input", () => {
    for (const value of [null, undefined, {}, "x", 5]) {
      expect(sortByTimestampDesc(value)).toEqual([]);
    }
    expect(sortByTimestampDesc([])).toEqual([]);
  });

  it("treats missing/non-numeric timestamps as 0", () => {
    const sorted = sortByTimestampDesc([entry("bad"), entry(50), { rating: 1 }]);
    expect(sorted[0].timestamp).toBe(50);
    expect(sorted).toHaveLength(3);
  });
});

describe("formatRatingTimestamp — Happy Path", () => {
  it("formats unix seconds as UTC YYYY-MM-DD HH:MM", () => {
    expect(formatRatingTimestamp(1735689600)).toBe("2025-01-01 00:00");
    expect(formatRatingTimestamp(1735776000)).toBe("2025-01-02 00:00");
  });
});

describe("formatRatingTimestamp — Edge Cases", () => {
  it("returns empty string for non-finite or invalid input", () => {
    for (const value of [undefined, null, NaN, Infinity, "1735689600", {}, Number.MAX_SAFE_INTEGER * 10]) {
      expect(formatRatingTimestamp(value)).toBe("");
    }
  });
});

describe("toAiPayload — Happy Path", () => {
  const ratings = [entry(1735776000, 2, "great day"), entry(1735689600, -1, "rough")];

  it("includes sanitized note text only when opted in", () => {
    expect(toAiPayload(ratings, true)).toEqual([
      { rating: 2, note: "great day", date: "2025-01-02 00:00" },
      { rating: -1, note: "rough", date: "2025-01-01 00:00" },
    ]);
  });
});

describe("toAiPayload — Regression (security fix: notes excluded by default)", () => {
  const ratings = [entry(1735776000, 2, "personal journal text")];

  it("omits note text by default so it never leaves the device", () => {
    expect(toAiPayload(ratings)).toEqual([{ rating: 2, note: "", date: "2025-01-02 00:00" }]);
    expect(toAiPayload(ratings, false)[0].note).toBe("");
  });

  it("never leaks uuid or raw timestamp into the payload", () => {
    const [payload] = toAiPayload(ratings, true);
    expect(Object.keys(payload).sort()).toEqual(["date", "note", "rating"]);
  });
});

describe("toAiPayload — Edge Cases", () => {
  it("returns an empty array for non-array input", () => {
    expect(toAiPayload(null)).toEqual([]);
    expect(toAiPayload(undefined)).toEqual([]);
    expect(toAiPayload([])).toEqual([]);
  });

  it("maps non-numeric ratings to null and collapses note newlines when included", () => {
    const [payload] = toAiPayload([{ timestamp: 1735689600, rating: "high", note: "a\nb" }], true);
    expect(payload.rating).toBeNull();
    expect(payload.note).toBe("a b");
  });

  it("caps included notes at MOOD_NOTE_MAX_LENGTH", () => {
    const [payload] = toAiPayload([entry(1735689600, 0, "x".repeat(900))], true);
    expect(payload.note.length).toBeLessThanOrEqual(500);
    expect(payload.note.endsWith("…")).toBe(true);
  });
});
