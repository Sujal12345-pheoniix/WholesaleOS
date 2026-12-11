import { describe, expect, it } from "vitest";
import {
  addPaise,
  divideRounded,
  formatRupees,
  lineAmount,
  parseQuantityThousandths,
  parseRupees,
  percentOf,
} from "@/lib/money/money";
import { effectiveUnitPrice, splitGst } from "@/lib/quotations/pricing";
import { rupeeInputSchema } from "@/lib/validation/money";

describe("money parsing and formatting", () => {
  it("parses rupees into exact paise", () => {
    expect(parseRupees("1250")).toBe(125000n);
    expect(parseRupees("1250.5")).toBe(125050n);
    expect(parseRupees("0.10")).toBe(10n);
  });

  it("avoids floating-point drift in sums", () => {
    // 0.1 + 0.2 is 0.30000000000000004 in floats; here it is exact.
    expect(formatRupees(addPaise(parseRupees("0.1"), parseRupees("0.2")))).toBe("0.30");
  });

  it("rejects amounts with more than two decimals or bad characters", () => {
    expect(() => parseRupees("10.555")).toThrow(RangeError);
    expect(() => parseRupees("-5")).toThrow(RangeError);
    expect(() => parseRupees("12a")).toThrow(RangeError);
    expect(() => parseRupees("")).toThrow(RangeError);
  });

  it("formats paise back to two decimals", () => {
    expect(formatRupees(125050n)).toBe("1250.50");
    expect(formatRupees(5n)).toBe("0.05");
    expect(formatRupees(-250n)).toBe("-2.50");
  });
});

describe("rounding", () => {
  it("rounds half away from zero", () => {
    expect(divideRounded(5n, 2n)).toBe(3n);
    expect(divideRounded(-5n, 2n)).toBe(-3n);
    expect(divideRounded(4n, 3n)).toBe(1n);
  });

  it("computes line amounts with quantities in thousandths", () => {
    // 2.5 kg at Rs 333.33/kg = 833.325 -> rounds half away to 833.33
    expect(lineAmount(parseRupees("333.33"), parseQuantityThousandths("2.5"))).toBe(83333n);
    expect(lineAmount(parseRupees("100"), parseQuantityThousandths("0.125"))).toBe(1250n);
  });

  it("computes percentages in basis points", () => {
    expect(percentOf(parseRupees("1000"), 1800)).toBe(parseRupees("180"));
    expect(percentOf(parseRupees("0.05"), 1250)).toBe(1n);
    expect(() => percentOf(10n, 10001)).toThrow(RangeError);
  });

  it("validates quantities", () => {
    expect(parseQuantityThousandths("3")).toBe(3000n);
    expect(() => parseQuantityThousandths("1.2345")).toThrow(RangeError);
  });
});

describe("pricing", () => {
  it("uses the negotiated price when one exists, otherwise the quoted price", () => {
    expect(effectiveUnitPrice(parseRupees("420"), parseRupees("410"))).toBe(parseRupees("410"));
    expect(effectiveUnitPrice(parseRupees("420"), null)).toBe(parseRupees("420"));
  });

  it("adds GST on top when the price excludes it", () => {
    const split = splitGst(parseRupees("1000"), 1800, false);
    expect(formatRupees(split.taxableUnit)).toBe("1000.00");
    expect(formatRupees(split.gstUnit)).toBe("180.00");
    expect(formatRupees(split.totalUnit)).toBe("1180.00");
  });

  it("backs GST out when the price already includes it", () => {
    // 1180 incl. 18% GST -> taxable 1000.00, GST 180.00
    const split = splitGst(parseRupees("1180"), 1800, true);
    expect(formatRupees(split.taxableUnit)).toBe("1000.00");
    expect(formatRupees(split.gstUnit)).toBe("180.00");
    expect(formatRupees(split.totalUnit)).toBe("1180.00");
  });

  it("keeps taxable value and GST summing exactly to the total when GST is included", () => {
    const split = splitGst(parseRupees("99.99"), 1200, true);
    expect(split.taxableUnit + split.gstUnit).toBe(split.totalUnit);
  });
});

describe("rupee input schema", () => {
  it("accepts valid amounts and returns paise", () => {
    expect(rupeeInputSchema.parse(" 1250.50 ")).toBe(125050n);
  });

  it("rejects invalid input with a clear message", () => {
    const result = rupeeInputSchema.safeParse("12.345");
    expect(result.success).toBe(false);
  });
});
