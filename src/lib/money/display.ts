/**
 * Display-only formatting for amounts that the database has already computed.
 * No arithmetic happens here: the decimal string is grouped and prefixed, never recalculated.
 */

/** Groups the integer part Indian-style (12,34,567) and prefixes the rupee sign. */
export function formatInr(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "₹0.00";
  const text = String(value).trim();
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const cents = fraction.padEnd(2, "0").slice(0, 2);
  const grouped =
    whole.length <= 3
      ? whole
      : whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + whole.slice(-3);
  return `${negative ? "-" : ""}₹${grouped}.${cents}`;
}

/** Quantities keep up to three decimals; trailing zeros are dropped for reading. */
export function formatQuantity(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0";
  const text = String(value);
  if (!text.includes(".")) return text;
  return text.replace(/0+$/, "").replace(/\.$/, "");
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

/** Formats a quantity held in thousandths (2500n -> "2.5") for reading. */
export function formatQuantityThousandths(thousandths: bigint): string {
  const negative = thousandths < 0n;
  const absolute = negative ? -thousandths : thousandths;
  const whole = absolute / 1000n;
  const fraction = (absolute % 1000n).toString().padStart(3, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${fraction ? `.${fraction}` : ""}`;
}
