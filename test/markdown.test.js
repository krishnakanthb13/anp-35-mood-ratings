import { buildAiReviewNoteMarkdown, renderAiReview, renderPlainReport } from "../lib/utils/markdown.js";
import { REVIEW_MODES } from "../lib/constants.js";

const rating = (timestamp, ratingValue, note = "") => ({ timestamp, rating: ratingValue, note, uuid: "u" });
const FIRST = rating(1735776000, 2, "great"); // 2025-01-02 00:00 UTC
const SECOND = rating(1735689600, -1, "rough day"); // 2025-01-01 00:00 UTC

describe("renderPlainReport — Happy Path", () => {
  it("renders the days heading followed by the JSON code block", () => {
    const result = renderPlainReport([FIRST], 7);
    expect(result.startsWith("- Mood Ratings for the Last **7 Days**:\n\n```\n")).toBe(true);
    expect(result).toContain('"rating": 2');
    expect(result.endsWith("\n```")).toBe(true);
  });
});

describe("renderPlainReport — Edge Cases", () => {
  it("renders an empty JSON array for missing/non-array input", () => {
    expect(renderPlainReport([], 10)).toContain("[]");
    expect(renderPlainReport(null, 10)).toContain("[]");
    expect(renderPlainReport(undefined, 10)).toContain("**10 Days**");
  });
});

describe("renderAiReview — Happy Path (comprehensive)", () => {
  it("renders Summary, Trends, and Takeaways sections as bullets", () => {
    const result = renderAiReview({
      fields: {
        summary: "A steadier week overall.",
        trends: ["Mornings were better.", "Evenings dipped."],
        takeaways: ["Protect sleep."],
        perRating: [],
      },
      ratings: [FIRST, SECOND],
      mode: REVIEW_MODES.COMPREHENSIVE,
    });
    expect(result).toContain("### Summary\n\nA steadier week overall.");
    expect(result).toContain("### Trends\n\n- Mornings were better.\n- Evenings dipped.");
    expect(result).toContain("### Takeaways\n\n- Protect sleep.");
  });
});

describe("renderAiReview — Happy Path (simple/comprehensiveSimple)", () => {
  it("returns only the summary paragraph in simple mode", () => {
    const result = renderAiReview({
      fields: { summary: "One paragraph summary.", trends: ["ignored"], takeaways: [], perRating: [] },
      ratings: [FIRST],
      mode: REVIEW_MODES.SIMPLE,
    });
    expect(result).toBe("One paragraph summary.");
  });

  it("returns only the summary paragraph in comprehensiveSimple mode", () => {
    const result = renderAiReview({
      fields: { summary: "Concise but complete.", trends: [], takeaways: [], perRating: [] },
      ratings: [FIRST],
      mode: REVIEW_MODES.COMPREHENSIVE_SIMPLE,
    });
    expect(result).toBe("Concise but complete.");
  });
});

describe("renderAiReview — Happy Path (perRating)", () => {
  it("pairs each observation with its source rating by index, after the summary", () => {
    const result = renderAiReview({
      fields: {
        summary: "Better week.",
        trends: [],
        takeaways: [],
        perRating: [{ observation: "Felt great" }, { observation: "Rough morning" }],
      },
      ratings: [FIRST, SECOND],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toBe(
      "Better week.\n\n" +
        "- **2025-01-02 00:00 · Rating 2** — great: Felt great\n" +
        "- **2025-01-01 00:00 · Rating -1** — rough day: Rough morning",
    );
  });
});

describe("renderAiReview — Happy Path (perRating pairing)", () => {
  it("pairs observations by their reported index and orders them by it (regression)", () => {
    const result = renderAiReview({
      fields: {
        summary: "",
        trends: [],
        takeaways: [],
        perRating: [
          { index: 1, observation: "Second obs" },
          { index: 0, observation: "First obs" },
        ],
      },
      ratings: [FIRST, SECOND],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toBe(
      "- **2025-01-02 00:00 · Rating 2** — great: First obs\n" +
        "- **2025-01-01 00:00 · Rating -1** — rough day: Second obs",
    );
  });
});

describe("renderAiReview — Edge Cases", () => {
  it("falls back to 'No details returned.' for empty comprehensive fields", () => {
    const result = renderAiReview({
      fields: { summary: "", trends: [], takeaways: [], perRating: [] },
      ratings: [],
      mode: REVIEW_MODES.COMPREHENSIVE,
    });
    expect(result).toContain("### Summary\n\nNo details returned.");
    expect(result).toContain("### Trends\n\n- No details returned.");
    expect(result).toContain("### Takeaways\n\n- No details returned.");
  });

  it("falls back to the placeholder for an empty simple summary", () => {
    expect(
      renderAiReview({
        fields: { summary: "  ", trends: [], takeaways: [], perRating: [] },
        ratings: [],
        mode: REVIEW_MODES.SIMPLE,
      }),
    ).toBe("No details returned.");
  });

  it("emits a fallback bullet when per-rating observations are missing", () => {
    const result = renderAiReview({
      fields: { summary: "", trends: [], takeaways: [], perRating: [] },
      ratings: [FIRST],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toBe("- No details returned.");
  });

  it("labels observations beyond the source list as Unknown date / Rating ?", () => {
    const result = renderAiReview({
      fields: {
        summary: "",
        trends: [],
        takeaways: [],
        perRating: [{ observation: "One" }, { observation: "Two" }],
      },
      ratings: [FIRST],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toContain("- **Unknown date · Rating ?**: Two");
  });

  it("defaults unknown modes to the per-rating layout", () => {
    const result = renderAiReview({
      fields: { summary: "S.", trends: [], takeaways: [], perRating: [{ observation: "O" }] },
      ratings: [FIRST],
      mode: "bogus",
    });
    expect(result).toContain("Rating 2");
  });

  it("falls back to response position for out-of-range indices (regression)", () => {
    const result = renderAiReview({
      fields: { summary: "", trends: [], takeaways: [], perRating: [{ index: 99, observation: "O" }] },
      ratings: [FIRST],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toContain("2025-01-02 00:00");
  });

  it("renders an unknown rating label for a non-finite rating (regression)", () => {
    const result = renderAiReview({
      fields: { summary: "", trends: [], takeaways: [], perRating: [{ index: 0, observation: "O" }] },
      ratings: [{ timestamp: 1735776000, rating: NaN, note: "", uuid: "u" }],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toContain("Rating ?");
  });
});

describe("renderAiReview — Regression (injection containment)", () => {
  it("escapes markdown in model fields and source notes", () => {
    const result = renderAiReview({
      fields: { summary: "# Heading\n- item", trends: [], takeaways: [], perRating: [] },
      ratings: [],
      mode: REVIEW_MODES.SIMPLE,
    });
    expect(result).not.toContain("\n");
    expect(result).toContain("\\# Heading");
  });

  it("escapes markdown in per-rating source notes", () => {
    const result = renderAiReview({
      fields: { summary: "", trends: [], takeaways: [], perRating: [{ observation: "ok" }] },
      ratings: [rating(1735776000, 1, "#neg *sad*")],
      mode: REVIEW_MODES.PER_RATING,
    });
    expect(result).toContain("\\#neg \\*sad\\*");
  });

  it("neutralizes a summary that begins with a block marker (regression)", () => {
    const result = renderAiReview({
      fields: { summary: "- injected list", trends: [], takeaways: [], perRating: [] },
      ratings: [],
      mode: REVIEW_MODES.SIMPLE,
    });
    expect(result).toBe("\\- injected list");
  });
});

describe("buildAiReviewNoteMarkdown — Happy Path", () => {
  const base = {
    ratingsJson: '[{"rating":1,"note":"","date":"2025-01-01 00:00"}]',
    title: "MR_AI_Review_261210_143012",
    numberOfDays: 10,
    reviewStyle: "simple",
    includeNoteText: false,
    model: "gemini-3.1-flash-lite",
  };

  it("appends the provenance footer lines in order", () => {
    const result = buildAiReviewNoteMarkdown("Body text.", base);
    expect(result).toBe(
      "Body text.\n" +
        `> Mood Ratings: ${base.ratingsJson}.\n` +
        "> When: MR_AI_Review_261210_143012.\n" +
        "> Data Range: For the Last 10 Days.\n" +
        "> Review Style: simple.\n" +
        "> Include Mood Note Text: false.\n" +
        "> Model: gemini-3.1-flash-lite.",
    );
  });

  it("always records the review style and note-text choice in the footer", () => {
    const result = buildAiReviewNoteMarkdown("B.", { ...base, reviewStyle: "comprehensive", includeNoteText: true });
    expect(result).toContain("> Review Style: comprehensive.");
    expect(result).toContain("> Include Mood Note Text: true.");
    expect(result).not.toContain("Include Comprehensive Review Report");
  });

  it("escapes markdown in the model label (fallback annotations)", () => {
    const result = buildAiReviewNoteMarkdown("B.", {
      ...base,
      model: "gemini-3.5-flash-lite (fallback from gemini-4-hydrogen)",
    });
    expect(result).toContain("> Model: gemini-3.5-flash-lite \\(fallback from gemini-4-hydrogen\\).");
  });
});
