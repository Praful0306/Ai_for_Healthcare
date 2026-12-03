import { describe, expect, it } from "vitest";
import { fmtCountdown, fmtDate, fmtDateTime, maskPhone } from "@/lib/format";

describe("format utilities", () => {
  it("masks Indian phone numbers without leaking middle digits", () => {
    expect(maskPhone("+919876543210")).toBe("+9198******10");
    expect(maskPhone(null)).toBe("—");
  });

  it("formats countdown durations cleanly", () => {
    expect(fmtCountdown(23 * 3600 + 41 * 60)).toBe("23h 41m");
    expect(fmtCountdown(900)).toBe("15m");
    expect(fmtCountdown(0)).toBe("0m");
  });

  it("formats ISO dates in Indian locale", () => {
    const out = fmtDate("2026-12-03T10:00:00Z", "en");
    expect(out).toContain("2026");
    const dtOut = fmtDateTime("2026-12-03T10:00:00Z", "kn");
    expect(dtOut.length).toBeGreaterThan(5);
  });
});
