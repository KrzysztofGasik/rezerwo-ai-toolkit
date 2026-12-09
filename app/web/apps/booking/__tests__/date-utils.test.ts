import { describe, expect, it } from "vitest";
import { formatBookingRange, formatBookingTime, toOfficeDate } from "@rezerwo/date-utils";
describe("booking date utilities", () => {
  it("formats a booking time and range", () => {
    expect(formatBookingTime("2026-01-15T13:00:00.000Z")).toMatch(/13:00|14:00/);
    expect(formatBookingRange("2026-01-15T13:00:00.000Z", "2026-01-15T14:30:00.000Z")).toMatch(/13:00|14:00/);
  });
  it("converts a timestamp to the office calendar date", () => { expect(toOfficeDate("2026-01-15T23:30:00.000Z", "Europe/Warsaw")).toBe("2026-01-16"); });
});
