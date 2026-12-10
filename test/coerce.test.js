import { normalizePromptResult, parseNumberOfDays, toBoolean } from "../lib/utils/coerce.js";

describe("toBoolean — Happy Path", () => {
  it("returns booleans unchanged", () => {
    expect(toBoolean(true)).toBe(true);
    expect(toBoolean(false)).toBe(false);
  });

  it("treats non-zero finite numbers as true and zero/NaN as false", () => {
    expect(toBoolean(1)).toBe(true);
    expect(toBoolean(-2)).toBe(true);
    expect(toBoolean(0)).toBe(false);
    expect(toBoolean(NaN)).toBe(false);
  });

  it("recognizes common true tokens case-insensitively", () => {
    for (const value of ["true", "True", "1", "yes", "on", "checked", " YES "]) {
      expect(toBoolean(value)).toBe(true);
    }
  });

  it("recognizes common false tokens", () => {
    for (const value of ["", "false", "0", "no", "off", "unchecked", " FALSE "]) {
      expect(toBoolean(value)).toBe(false);
    }
  });
});

describe("toBoolean — Edge Cases", () => {
  it("treats unknown non-empty strings as checked (hosts echoing labels)", () => {
    expect(toBoolean("I agree to send my mood ratings to Google Gemini (required)")).toBe(true);
  });

  it("falls back to Boolean() for null, undefined, and objects", () => {
    expect(toBoolean(null)).toBe(false);
    expect(toBoolean(undefined)).toBe(false);
    expect(toBoolean({})).toBe(true);
  });
});

describe("normalizePromptResult — Happy Path", () => {
  const inputs = [{ label: "First" }, { label: "Second" }];

  it("passes arrays through unchanged", () => {
    expect(normalizePromptResult(["a", "b"], inputs)).toEqual(["a", "b"]);
  });

  it("maps label-keyed objects positionally", () => {
    expect(normalizePromptResult({ First: "a", Second: "b" }, inputs)).toEqual(["a", "b"]);
  });

  it("falls back to numeric keys for objects without labels", () => {
    expect(normalizePromptResult({ 0: "a", 1: "b" }, inputs)).toEqual(["a", "b"]);
  });

  it("wraps a lone primitive answer in an array", () => {
    expect(normalizePromptResult("only", inputs)).toEqual(["only"]);
  });
});

describe("normalizePromptResult — Edge Cases", () => {
  it("returns null for null/undefined (cancellation)", () => {
    expect(normalizePromptResult(null, [{ label: "X" }])).toBeNull();
    expect(normalizePromptResult(undefined, [{ label: "X" }])).toBeNull();
  });

  it("defaults inputs to an empty list", () => {
    expect(normalizePromptResult("x")).toEqual(["x"]);
    expect(normalizePromptResult({})).toEqual([]);
  });
});

describe("parseNumberOfDays — Happy Path", () => {
  it("parses numeric strings, trimming whitespace", () => {
    expect(parseNumberOfDays("7")).toBe(7);
    expect(parseNumberOfDays(" 30 ")).toBe(30);
  });

  it("accepts numbers and floors fractional days", () => {
    expect(parseNumberOfDays(14)).toBe(14);
    expect(parseNumberOfDays(3.9)).toBe(3);
  });
});

describe("parseNumberOfDays — Edge Cases", () => {
  it("falls back for blank, non-numeric, zero, negative, and nullish input", () => {
    for (const value of ["", "abc", "10abc", 0, -5, NaN, null, undefined]) {
      expect(parseNumberOfDays(value)).toBe(10);
    }
  });

  it("honors a custom fallback", () => {
    expect(parseNumberOfDays("nope", 30)).toBe(30);
  });

  it("clamps sub-day positive values up to 1", () => {
    expect(parseNumberOfDays("0.5")).toBe(1);
  });
});
