/**
 * Decimal-safe rupee arithmetic.
 *
 * Money is held as an integer count of paise (bigint). JavaScript floats are never used
 * for money. Rounding is "half away from zero" to the paisa, applied once per calculation.
 * Quantities are held as an integer count of thousandths (up to 3 decimal places, e.g. 2.500 kg).
 */

export type Paise = bigint;

const RUPEE_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
const QUANTITY_PATTERN = /^\d{1,9}(\.\d{1,3})?$/;

/** Parses a rupee string such as "1250" or "1250.5" into paise. Throws on invalid input. */
export function parseRupees(input: string): Paise {
  const value = input.trim();
  if (!RUPEE_PATTERN.test(value)) {
    throw new RangeError(`Invalid rupee amount: "${input}"`);
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/** Formats paise as a plain two-decimal string, e.g. 125050n -> "1250.50". */
export function formatRupees(amount: Paise): string {
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

/** Parses a quantity such as "2.5" into thousandths (2500n). */
export function parseQuantityThousandths(input: string): bigint {
  const value = input.trim();
  if (!QUANTITY_PATTERN.test(value)) {
    throw new RangeError(`Invalid quantity: "${input}"`);
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
}

/** Divides and rounds half away from zero. */
export function divideRounded(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("Division by zero");
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const rounded = (n * 2n + d) / (d * 2n);
  return negative ? -rounded : rounded;
}

export function addPaise(...values: Paise[]): Paise {
  return values.reduce((sum, value) => sum + value, 0n);
}

/** Line amount = unit price x quantity, rounded to the paisa. */
export function lineAmount(unitPrice: Paise, quantityThousandths: bigint): Paise {
  return divideRounded(unitPrice * quantityThousandths, 1000n);
}

/**
 * Applies a percentage given in basis points (1800 = 18.00%) to an amount, rounded to the paisa.
 */
export function percentOf(amount: Paise, basisPoints: number): Paise {
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) {
    throw new RangeError(`Invalid basis points: ${basisPoints}`);
  }
  return divideRounded(amount * BigInt(basisPoints), 10000n);
}
