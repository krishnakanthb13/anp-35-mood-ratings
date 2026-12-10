import {
  assertHttpsUrl,
  assertSecureResponseUrl,
  escapeMarkdownInline,
  sanitizeInline,
  trimText,
} from "../lib/utils/security.js";

describe("sanitizeInline — Happy Path", () => {
  it("collapses whitespace and newlines onto a single line", () => {
    expect(sanitizeInline("hello\n\n  world\t again")).toBe("hello world again");
  });

  it("trims surrounding whitespace", () => {
    expect(sanitizeInline("  padded  ")).toBe("padded");
  });
});

describe("sanitizeInline — Edge Cases", () => {
  it("returns empty string for non-strings", () => {
    for (const value of [null, undefined, 42, {}, [], true]) {
      expect(sanitizeInline(value)).toBe("");
    }
  });

  it("returns empty string for a non-positive cap", () => {
    expect(sanitizeInline("text", 0)).toBe("");
    expect(sanitizeInline("text", -1)).toBe("");
  });

  it("replaces control characters and line separators with spaces", () => {
    expect(sanitizeInline("ab c")).toBe("a b c");
  });

  it("strips invisible formatting characters without leaving gaps", () => {
    expect(sanitizeInline("a­b")).toBe("ab");
  });

  it("preserves zero-width joiner so emoji sequences survive", () => {
    expect(sanitizeInline("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  });
});

describe("sanitizeInline — Error Handling / Regression", () => {
  it("truncates overlong text to the cap with a trailing ellipsis", () => {
    const result = sanitizeInline("x".repeat(600), 500);
    expect(result.length).toBeLessThanOrEqual(500);
    expect(result.endsWith("…")).toBe(true);
    expect(result.startsWith("xxxx")).toBe(true);
  });

  it("never splits a surrogate pair when truncating (regression)", () => {
    const result = sanitizeInline("😀".repeat(10), 5);
    expect(Array.from(result).length).toBeLessThanOrEqual(5);
    expect(result).not.toContain("�");
  });

  it("prevents markdown block breakout from newlines (regression)", () => {
    const result = sanitizeInline("ok\n# Injected Heading\n- fake item");
    expect(result).not.toContain("\n");
    expect(result).toContain("# Injected Heading");
  });

  it("never returns more UTF-16 units than the cap, even for astral text (regression)", () => {
    const result = sanitizeInline("😀".repeat(600), 500);
    expect(result.length).toBeLessThanOrEqual(500);
    expect(result.endsWith("…")).toBe(true);
  });
});

describe("trimText — Edge Cases", () => {
  it("trims strings and returns empty for non-strings instead of throwing", () => {
    expect(trimText("  x  ")).toBe("x");
    for (const value of [null, undefined, 7, {}]) {
      expect(trimText(value)).toBe("");
    }
  });
});

describe("escapeMarkdownInline — Happy Path", () => {
  it("escapes markdown and HTML special characters", () => {
    expect(escapeMarkdownInline("# Hi *there* [link](url)")).toBe("\\# Hi \\*there\\* \\[link\\]\\(url\\)");
    expect(escapeMarkdownInline("a <b> & c")).toBe("a &lt;b&gt; &amp; c");
  });

  it("collapses newlines so the value cannot start a new block", () => {
    expect(escapeMarkdownInline("line1\nline2")).toBe("line1 line2");
  });

  it("escapes leading block starters so a value cannot become a list or rule (regression)", () => {
    expect(escapeMarkdownInline("- sneaky item")).toBe("\\- sneaky item");
    expect(escapeMarkdownInline("+ plus item")).toBe("\\+ plus item");
    expect(escapeMarkdownInline("= setext")).toBe("\\= setext");
    expect(escapeMarkdownInline("---")).toBe("\\---");
    expect(escapeMarkdownInline("1. ordered")).toBe("1\\. ordered");
    expect(escapeMarkdownInline("2) ordered")).toBe("2\\) ordered");
  });

  it("escapes a backslash exactly once, not four times (regression)", () => {
    expect(escapeMarkdownInline("a\\b")).toBe("a\\\\b");
  });
});

describe("escapeMarkdownInline — Edge Cases", () => {
  it("returns empty string for non-strings and blank input", () => {
    for (const value of [null, undefined, 5, {}, "   "]) {
      expect(escapeMarkdownInline(value)).toBe("");
    }
  });
});

describe("assertHttpsUrl — Happy Path / Error Handling", () => {
  it("accepts https URLs", () => {
    expect(() =>
      assertHttpsUrl("https://generativelanguage.googleapis.com/v1beta/models/x:generateContent"),
    ).not.toThrow();
  });

  it("rejects http URLs", () => {
    expect(() => assertHttpsUrl("http://example.com")).toThrow(/insecure/);
  });

  it("rejects malformed URLs", () => {
    expect(() => assertHttpsUrl("not a url")).toThrow(/malformed/);
  });
});

describe("assertSecureResponseUrl — Happy Path / Error Handling", () => {
  it("accepts responses that stayed on https (or carry no URL)", () => {
    expect(() => assertSecureResponseUrl({ url: "https://example.com/x" })).not.toThrow();
    expect(() => assertSecureResponseUrl({})).not.toThrow();
    expect(() => assertSecureResponseUrl(null)).not.toThrow();
    expect(() => assertSecureResponseUrl(undefined)).not.toThrow();
  });

  it("rejects a redirect chain that downgraded to http (regression)", () => {
    expect(() => assertSecureResponseUrl({ url: "http://generativelanguage.googleapis.com/v1beta" })).toThrow(
      /insecure \(non-HTTPS\) URL/,
    );
  });

  it("rejects a malformed final URL", () => {
    expect(() => assertSecureResponseUrl({ url: "ht!tp://%%%" })).toThrow(/malformed URL/);
  });

  it("rejects a redirect that ended on an unexpected host (regression)", () => {
    expect(() =>
      assertSecureResponseUrl({ url: "https://evil.example/v1beta/models/x" }, "generativelanguage.googleapis.com"),
    ).toThrow(/unexpected host/);
    expect(() =>
      assertSecureResponseUrl(
        { url: "https://generativelanguage.googleapis.com/v1beta/models/x" },
        "generativelanguage.googleapis.com",
      ),
    ).not.toThrow();
  });
});
