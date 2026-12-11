import { describe, expect, it } from "vitest";
import { formatDate, formatInr, formatQuantity, formatQuantityThousandths } from "@/lib/money/display";
import { todayIso } from "@/lib/dates";

describe("display formatting", () => {
  it("groups rupees in the Indian style", () => {
    expect(formatInr("0")).toBe("₹0.00");
    expect(formatInr("999.5")).toBe("₹999.50");
    expect(formatInr("1000")).toBe("₹1,000.00");
    expect(formatInr("125050.5")).toBe("₹1,25,050.50");
    expect(formatInr("12345678.25")).toBe("₹1,23,45,678.25");
    expect(formatInr("-4200")).toBe("-₹4,200.00");
  });

  it("shows an empty amount as zero rather than blank", () => {
    expect(formatInr(null)).toBe("₹0.00");
    expect(formatInr("")).toBe("₹0.00");
  });

  it("drops trailing zeros from quantities", () => {
    expect(formatQuantity("10.000")).toBe("10");
    expect(formatQuantity("2.500")).toBe("2.5");
    expect(formatQuantityThousandths(2500n)).toBe("2.5");
    expect(formatQuantityThousandths(1000n)).toBe("1");
    expect(formatQuantityThousandths(1n)).toBe("0.001");
  });

  it("formats an ISO date as day, month, year", () => {
    expect(formatDate("2026-12-01")).toBe("01/12/2026");
    expect(formatDate(null)).toBe("—");
  });

  it("reports today's date in India, not UTC", () => {
    // 2026-12-10 20:00 UTC is already 2026-12-11 01:30 in India.
    expect(todayIso(new Date("2026-12-10T20:00:00Z"))).toBe("2026-12-11");
  });
});
