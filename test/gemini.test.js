import { jest } from "@jest/globals";
import {
  GeminiError,
  describeError,
  extractText,
  generateContent,
  generateContentWithRetry,
  generateStructuredFields,
  isRetryable,
  parseRetryAfter,
  warrantsModelFallback,
} from "../lib/api/gemini.js";
import { MOOD_REVIEW_FIELDS, MOOD_REVIEW_SCHEMA } from "../lib/constants.js";

const textBody = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });

function mockFetch(body, { status = 200, url } = {}) {
  return jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: { get: () => null },
    json: async () => body,
  });
}

describe("GeminiError — Happy Path", () => {
  it("is an Error carrying name, message, and status", () => {
    const err = new GeminiError("boom", 503);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("GeminiError");
    expect(err.message).toBe("boom");
    expect(err.status).toBe(503);
  });
});

describe("parseRetryAfter — Happy Path", () => {
  it("parses delta-seconds into milliseconds", () => {
    expect(parseRetryAfter("2")).toBe(2000);
    expect(parseRetryAfter(" 5 ")).toBe(5000);
  });

  it("parses HTTP dates into a bounded delay", () => {
    const future = new Date(Date.now() + 4000).toUTCString();
    const parsed = parseRetryAfter(future);
    expect(parsed).toBeGreaterThan(0);
    expect(parsed).toBeLessThanOrEqual(5000);
  });
});

describe("parseRetryAfter — Edge Cases", () => {
  it("caps delays at 15s and floors past/zero values to 0", () => {
    expect(parseRetryAfter("999")).toBe(15000);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter("-5")).toBe(0);
    expect(parseRetryAfter(new Date(Date.now() - 60000).toUTCString())).toBe(0);
  });

  it("returns undefined for absent or unparsable values", () => {
    for (const value of ["", "garbage", null, undefined, 42]) {
      expect(parseRetryAfter(value)).toBeUndefined();
    }
  });
});

describe("isRetryable / warrantsModelFallback — Happy Path", () => {
  it("retries overload, throttling, server, and transport failures only", () => {
    for (const status of [0, 429, 500, 502, 503, 504]) {
      expect(isRetryable(new GeminiError("x", status))).toBe(true);
    }
    for (const status of [400, 401, 403, 404]) {
      expect(isRetryable(new GeminiError("x", status))).toBe(false);
    }
    expect(isRetryable(new Error("plain"))).toBe(false);
    expect(isRetryable(null)).toBe(false);
  });

  it("falls back to the next model for 404 and model-not-found 400s", () => {
    expect(warrantsModelFallback(new GeminiError("x", 404))).toBe(true);
    expect(warrantsModelFallback(new GeminiError("models/m1 is not found for API version", 400))).toBe(true);
    expect(warrantsModelFallback(new GeminiError("model not supported", 400))).toBe(true);
    expect(warrantsModelFallback(new GeminiError("bad request", 400))).toBe(false);
    expect(warrantsModelFallback(new GeminiError("x", 429))).toBe(false);
    expect(warrantsModelFallback(new Error("x"))).toBe(false);
  });
});

describe("extractText — Happy Path / Edge Cases", () => {
  it("joins non-thought text parts and skips non-string parts", () => {
    const data = {
      candidates: [
        {
          content: {
            parts: [{ text: "Hel" }, { text: "IGNORED", thought: true }, { text: "lo" }, { nope: 1 }, { text: 5 }],
          },
        },
      ],
    };
    expect(extractText(data)).toBe("Hello");
  });

  it("returns empty string when there is no usable text", () => {
    expect(extractText(null)).toBe("");
    expect(extractText({})).toBe("");
    expect(extractText({ candidates: [] })).toBe("");
  });
});

describe("describeError — Happy Path / Error Handling", () => {
  it("maps auth failures to the API-key guidance", () => {
    expect(describeError(401, {})).toMatch(/rejected the API key/);
    expect(describeError(403, {})).toMatch(/rejected the API key/);
  });

  it("maps rate limiting and safety blocks to actionable messages", () => {
    expect(describeError(429, {})).toMatch(/rate limit/);
    expect(describeError(200, { promptFeedback: { blockReason: "SAFETY" } })).toMatch(
      /blocked this request \(SAFETY\)/,
    );
  });

  it("sanitizes and caps upstream error text (regression)", () => {
    const result = describeError(400, { error: { message: `bad\ninput ${"x".repeat(500)}` } });
    expect(result).toContain("Gemini error 400: bad input");
    expect(result).not.toContain("\n");
    expect(result.length).toBeLessThan(400);
  });

  it("falls back to a generic message without a body", () => {
    expect(describeError(500, null)).toBe("Gemini request failed with status 500.");
  });
});

describe("generateContent — Happy Path", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("returns the joined candidate text", async () => {
    global.fetch = mockFetch({
      candidates: [{ content: { parts: [{ text: "Hel" }, { text: "lo" }] } }],
    });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).resolves.toBe("Hello");
  });

  it("sends structured-output config, safety settings, and the key header", async () => {
    global.fetch = mockFetch(textBody("{}"));
    await generateContent({
      apiKey: "secret-test",
      model: "gemini-3.1-flash-lite",
      prompt: "p",
      responseSchema: MOOD_REVIEW_SCHEMA,
    });
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain("/models/gemini-3.1-flash-lite:generateContent");
    expect(options.headers["x-goog-api-key"]).toBe("secret-test");
    expect(options.headers.Accept).toBe("application/json");
    const body = JSON.parse(options.body);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.generationConfig.responseSchema).toEqual(MOOD_REVIEW_SCHEMA);
    expect(body.generationConfig.temperature).toBe(0.4);
    expect(body.safetySettings).toHaveLength(4);
    expect(body.contents[0].parts[0].text).toBe("p");
  });

  it("omits structured-output config when no schema is given", async () => {
    global.fetch = mockFetch(textBody("hi"));
    await generateContent({ apiKey: "k", model: "m1", prompt: "p" });
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.generationConfig.responseMimeType).toBeUndefined();
  });
});

describe("generateContent — Error Handling", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("throws a 401 GeminiError when no API key is configured", async () => {
    await expect(generateContent({ apiKey: "", model: "m1", prompt: "p" })).rejects.toMatchObject({
      name: "GeminiError",
      status: 401,
    });
  });

  it("maps HTTP failures through describeError with the status attached", async () => {
    global.fetch = mockFetch({ error: { message: "API key expired" } }, { status: 403 });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toMatchObject({
      name: "GeminiError",
      status: 403,
    });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(/rejected the API key/);
  });

  it("throws when the prompt is blocked despite a 200 status", async () => {
    global.fetch = mockFetch({ promptFeedback: { blockReason: "SAFETY" } });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(/blocked this request/);
  });

  it("explains empty answers using the finish reason", async () => {
    global.fetch = mockFetch({ candidates: [{ content: { parts: [] }, finishReason: "STOP" }] });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(/empty response/);

    global.fetch = mockFetch({ candidates: [{ content: { parts: [] }, finishReason: "MAX_TOKENS" }] });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(/output token limit/);
  });

  it("wraps network failures as status 0 with the sanitized detail", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("socket hang up"));
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toMatchObject({ status: 0 });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(
      /Could not reach Gemini: socket hang up/,
    );
  });

  it("rejects a redirect chain that downgraded off HTTPS (regression)", async () => {
    global.fetch = mockFetch(textBody("hi"), { url: "http://generativelanguage.googleapis.com/v1beta/models/m1" });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(
      /insecure \(non-HTTPS\) URL/,
    );
  });

  it("rejects a redirect that left the Gemini host (regression)", async () => {
    global.fetch = mockFetch(textBody("hi"), { url: "https://evil.example/v1beta/models/m1" });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(/unexpected host/);
  });

  it("reports an unreadable success body distinctly from an empty answer (regression)", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      url: "https://generativelanguage.googleapis.com/v1beta/models/m1",
      headers: { get: () => null },
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p" })).rejects.toThrow(
      /response body that was not valid JSON/,
    );
  });

  it("aborts with a 504 when Gemini does not respond in time", async () => {
    global.fetch = jest.fn(
      (url, options) =>
        new Promise((_, reject) => {
          options.signal.addEventListener("abort", () => {
            const err = new Error("The operation was aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
    );
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p", timeoutMs: 20 })).rejects.toMatchObject({
      name: "GeminiError",
      status: 504,
    });
  });

  it("ignores an invalid zero timeout instead of aborting instantly (regression: safeTimeoutMs)", async () => {
    global.fetch = mockFetch(textBody("fine"));
    await expect(generateContent({ apiKey: "k", model: "m1", prompt: "p", timeoutMs: 0 })).resolves.toBe("fine");
  });
});

describe("generateContentWithRetry — Happy Path", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("falls through to the next model after retryable overloads and reports the model used", async () => {
    const onModelUsed = jest.fn();
    global.fetch = jest.fn(async (url) => {
      if (url.includes("model-one")) {
        return {
          ok: false,
          status: 503,
          headers: { get: () => null },
          json: async () => ({ error: { message: "high demand" } }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => textBody("from two") };
    });

    const result = await generateContentWithRetry({
      apiKey: "k",
      models: ["model-one", "model-two"],
      prompt: "p",
      retryDelayMs: 1,
      onModelUsed,
    });

    expect(result).toBe("from two");
    expect(onModelUsed).toHaveBeenCalledWith("model-two");
    expect(global.fetch).toHaveBeenCalledTimes(3); // 2 attempts on model-one, then model-two
  });

  it("moves to the next model immediately on a 404", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: { get: () => null },
        json: async () => ({ error: { message: "not found" } }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => null }, json: async () => textBody("ok") });

    await expect(
      generateContentWithRetry({ apiKey: "k", models: ["gone", "here"], prompt: "p", retryDelayMs: 1 }),
    ).resolves.toBe("ok");
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});

describe("generateContentWithRetry — Error Handling", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("throws immediately on hard failures without retrying", async () => {
    global.fetch = mockFetch({ error: { message: "bad key" } }, { status: 401 });
    await expect(
      generateContentWithRetry({ apiKey: "k", models: ["m1", "m2"], prompt: "p", retryDelayMs: 1 }),
    ).rejects.toMatchObject({ status: 401 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("annotates the final error with every model tried when all fail", async () => {
    global.fetch = mockFetch({ error: { message: "high demand" } }, { status: 503 });
    await expect(
      generateContentWithRetry({ apiKey: "k", models: ["model-one", "model-two"], prompt: "p", retryDelayMs: 1 }),
    ).rejects.toThrow(/\(Tried: model-one, model-two\./);
  });

  it("does not claim overload when the last error was something else (regression)", async () => {
    global.fetch = mockFetch({ error: { message: "high demand" } }, { status: 503 });
    const error = await generateContentWithRetry({
      apiKey: "k",
      models: ["m1", "m2"],
      prompt: "p",
      retryDelayMs: 1,
    }).catch((err) => err);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain("high demand");
    expect(error.message).not.toMatch(/overloaded or rate limited/);
  });

  it("treats a non-positive attempts value as a single attempt (regression)", async () => {
    global.fetch = mockFetch({ error: { message: "high demand" } }, { status: 503 });
    await expect(
      generateContentWithRetry({ apiKey: "k", models: ["m1"], attempts: 0, prompt: "p", retryDelayMs: 1 }),
    ).rejects.toThrow(/Tried: m1/);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("throws when no models are configured", async () => {
    await expect(generateContentWithRetry({ apiKey: "k", models: [], prompt: "p" })).rejects.toThrow(
      /No Gemini models/,
    );
  });
});

describe("generateStructuredFields — Happy Path", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  const structuredParams = {
    apiKey: "k",
    models: ["m1"],
    fields: MOOD_REVIEW_FIELDS,
    responseSchema: MOOD_REVIEW_SCHEMA,
    requiredField: "summary",
    prompt: "p",
    retryDelayMs: 1,
  };

  it("normalizes fields: single-line collapse, bare-string lists, nested observations", async () => {
    global.fetch = mockFetch(
      textBody(
        JSON.stringify({
          summary: "line1\nline2",
          trends: [" t1 ", "t2"],
          takeaways: "single takeaway",
          perRating: [{ observation: " ok " }, { observation: "" }, { observation: 123 }, null, { other: 1 }],
        }),
      ),
    );

    const result = await generateStructuredFields(structuredParams);
    expect(result).toEqual({
      summary: "line1 line2",
      trends: ["t1", "t2"],
      takeaways: ["single takeaway"],
      perRating: [{ index: 0, observation: "ok" }],
    });
  });

  it("preserves a model-reported index and falls back to response position (regression)", async () => {
    global.fetch = mockFetch(
      textBody(
        JSON.stringify({
          summary: "S.",
          trends: [],
          takeaways: [],
          perRating: [{ index: 2, observation: "third" }, { observation: "no index" }],
        }),
      ),
    );
    const result = await generateStructuredFields(structuredParams);
    expect(result.perRating).toEqual([
      { index: 2, observation: "third" },
      { index: 1, observation: "no index" },
    ]);
  });

  it("strips markdown fences around the JSON before parsing (regression)", async () => {
    global.fetch = mockFetch(
      textBody("```json\n" + JSON.stringify({ summary: "S.", trends: [], takeaways: [], perRating: [] }) + "\n```"),
    );
    const result = await generateStructuredFields(structuredParams);
    expect(result.summary).toBe("S.");
  });

  it("caps overlong fields per FIELD_MAX_LENGTHS (regression)", async () => {
    global.fetch = mockFetch(
      textBody(
        JSON.stringify({
          summary: "a".repeat(1300),
          trends: ["b".repeat(400)],
          takeaways: [],
          perRating: [{ observation: "c".repeat(700) }],
        }),
      ),
    );
    const result = await generateStructuredFields(structuredParams);
    expect(result.summary.length).toBeLessThanOrEqual(1200);
    expect(result.summary.endsWith("…")).toBe(true);
    expect(result.trends[0].length).toBeLessThanOrEqual(300);
    expect(result.perRating[0].observation.length).toBeLessThanOrEqual(500);
  });
});

describe("generateStructuredFields — Error Handling", () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  const structuredParams = {
    apiKey: "k",
    models: ["m1"],
    fields: MOOD_REVIEW_FIELDS,
    responseSchema: MOOD_REVIEW_SCHEMA,
    prompt: "p",
    retryDelayMs: 1,
  };

  it("throws a readable error for non-JSON model output", async () => {
    global.fetch = mockFetch(textBody("not json at all"));
    await expect(generateStructuredFields({ ...structuredParams, requiredField: "summary" })).rejects.toThrow(
      /not valid JSON/,
    );
  });

  it("throws for JSON that is not an object", async () => {
    global.fetch = mockFetch(textBody('"just a string"'));
    await expect(generateStructuredFields({ ...structuredParams, requiredField: "summary" })).rejects.toThrow(
      /unexpected response shape/,
    );
  });

  it("throws when the required field normalizes to empty", async () => {
    global.fetch = mockFetch(textBody(JSON.stringify({ summary: "   ", trends: [], takeaways: [], perRating: [] })));
    await expect(generateStructuredFields({ ...structuredParams, requiredField: "summary" })).rejects.toThrow(
      /empty mood review/,
    );
  });

  it("resolves with an empty summary when no field is required", async () => {
    global.fetch = mockFetch(textBody(JSON.stringify({ summary: "", trends: [], takeaways: [], perRating: [] })));
    const result = await generateStructuredFields(structuredParams);
    expect(result.summary).toBe("");
  });
});
