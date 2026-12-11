import { divideRounded, percentOf, type Paise } from "@/lib/money/money";

/** The price the business is actually negotiating on: the negotiated price when one exists. */
export function effectiveUnitPrice(quotedUnit: Paise, negotiatedUnit: Paise | null): Paise {
  return negotiatedUnit ?? quotedUnit;
}

export type GstSplit = {
  /** Price before GST, per unit. */
  taxableUnit: Paise;
  /** GST per unit. */
  gstUnit: Paise;
  /** Price including GST, per unit. */
  totalUnit: Paise;
};

/**
 * Splits a unit price into taxable value and GST.
 *
 * - gstIncluded = false: the price is before tax; GST is added on top.
 * - gstIncluded = true: the price already contains GST; the taxable value is backed out.
 *
 * `gstBasisPoints` is the GST rate in basis points (1800 = 18%).
 */
export function splitGst(unitPrice: Paise, gstBasisPoints: number, gstIncluded: boolean): GstSplit {
  if (gstIncluded) {
    const taxable = divideRounded(unitPrice * 10000n, BigInt(10000 + gstBasisPoints));
    return { taxableUnit: taxable, gstUnit: unitPrice - taxable, totalUnit: unitPrice };
  }
  const gst = percentOf(unitPrice, gstBasisPoints);
  return { taxableUnit: unitPrice, gstUnit: gst, totalUnit: unitPrice + gst };
}
