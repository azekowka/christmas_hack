import { describe, expect, it } from "vitest";
import { addDays, daysUntil, formatDate, todayIn, utcIsoToZonedLocal, zonedLocalToUtcIso } from "./format";

describe("time zone helpers", () => {
  it("converts local group time to UTC and back", () => {
    // Almaty is UTC+5 all year
    expect(zonedLocalToUtcIso("2026-12-20T18:00", "Asia/Almaty")).toBe("2026-12-20T13:00:00.000Z");
    expect(utcIsoToZonedLocal("2026-12-20T13:00:00.000Z", "Asia/Almaty")).toBe("2026-12-20T18:00");
    expect(zonedLocalToUtcIso("2026-12-31T23:30", "Europe/Moscow")).toBe("2026-12-31T20:30:00.000Z");
  });

  it("handles daylight saving time zones", () => {
    expect(zonedLocalToUtcIso("2026-07-01T12:00", "Europe/Berlin")).toBe("2026-07-01T10:00:00.000Z");
    expect(zonedLocalToUtcIso("2026-12-01T12:00", "Europe/Berlin")).toBe("2026-12-01T11:00:00.000Z");
  });

  it("rejects garbage", () => {
    expect(zonedLocalToUtcIso("tomorrow", "Asia/Almaty")).toBeNull();
    expect(zonedLocalToUtcIso("2026-12-20T18:00", "Not/AZone")).toBeNull();
  });

  it("date arithmetic and formatting", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(formatDate("2026-12-25")).toBe("25 декабря 2026 г.");
    expect(daysUntil(addDays(todayIn("Asia/Almaty"), 5), "Asia/Almaty")).toBe(5);
  });
});
