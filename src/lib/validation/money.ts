import { z } from "zod";
import { parseRupees, type Paise } from "@/lib/money/money";

/** Form input for a rupee amount. Validates the text and yields paise. */
export const rupeeInputSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter an amount in rupees, up to two decimals.")
  .transform((value, ctx): Paise => {
    try {
      return parseRupees(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a valid amount." });
      return z.NEVER;
    }
  });
