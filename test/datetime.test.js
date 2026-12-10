import { buildReportTitle, currentTimestampSeconds, formatStamp, fromTimestampSeconds } from "../lib/utils/datetime.js";

// Local-time constructor components make formatStamp expectations TZ-independent.
const FIXED_DATE = new Date(2026, 11, 10, 14, 30, 12);

describe("formatStamp — Happy Path", () => {
  it("formats YYMMDD_HHMMSS with zero padding", () => {
    expect(formatStamp(FIXED_DATE)).toBe("261210_143012");
  });

  it("pads single-digit month, day, and time components", () => {
    expect(formatStamp(new Date(2026, 0, 5, 3, 4, 5))).toBe("260105_030405");
  });
});

describe("buildReportTitle — Happy Path", () => {
  it("prefixes the stamp for both report kinds", () => {
    expect(buildReportTitle("MR_Report", FIXED_DATE)).toBe("MR_Report_261210_143012");
    expect(buildReportTitle("MR_AI_Review", FIXED_DATE)).toBe("MR_AI_Review_261210_143012");
  });
});

describe("fromTimestampSeconds — Happy Path", () => {
  it("subtracts whole days in seconds from the reference time", () => {
    // 2025-01-11T00:00:00Z minus 10 days = 2025-01-01T00:00:00Z
    expect(fromTimestampSeconds(10, Date.UTC(2025, 0, 11))).toBe(1735689600);
    expect(fromTimestampSeconds(1, Date.UTC(2025, 0, 11))).toBe(1736553600 - 86400);
    expect(fromTimestampSeconds(0, Date.UTC(2025, 0, 11))).toBe(1736553600);
  });

  it("floors the reference milliseconds to whole seconds", () => {
    expect(fromTimestampSeconds(1, Date.UTC(2025, 0, 11) + 999)).toBe(1736553600 - 86400);
  });
});

describe("currentTimestampSeconds — Happy Path", () => {
  it("floors milliseconds to whole unix seconds", () => {
    expect(currentTimestampSeconds(Date.UTC(2025, 0, 11))).toBe(1736553600);
    expect(currentTimestampSeconds(Date.UTC(2025, 0, 11) + 999)).toBe(1736553600);
  });
});
