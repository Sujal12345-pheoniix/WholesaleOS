import { z } from "zod";

/**
 * Parsing and validation of the reader's answer. Pure code with no server-only imports, so it can
 * be unit tested. The model's answer is untrusted input: each line is validated on its own, and a
 * line that does not fit the shape is dropped and counted. Nothing is invented: a missing price
 * stays null.
 */

export class ExtractionError extends Error {}

const decimal = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,3})?$/)
  .max(20);

export const extractedLineSchema = z.object({
  description: z.string().trim().min(1).max(300),
  specification: z.string().trim().max(200).nullable(),
  pack_unit: z.string().trim().max(30).nullable(),
  unit_price: decimal
    .refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v), "Price has at most two decimals.")
    .nullable(),
  gst_rate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .nullable(),
  moq: decimal.nullable(),
  notes: z.string().trim().max(500).nullable(),
});
export type ExtractedLine = z.infer<typeof extractedLineSchema>;

/** Pulls the JSON object out of a reply, tolerating code fences and stray text around it. */
export function parseModelJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new ExtractionError("The reader did not return a list.");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new ExtractionError("The reader's answer was not valid JSON.");
  }
}

/** Keeps only lines that pass validation. Returns the valid lines and how many were dropped. */
export function validateLines(raw: unknown): { lines: ExtractedLine[]; dropped: number } {
  const container = z.object({ lines: z.array(z.unknown()).max(500) }).safeParse(raw);
  if (!container.success) throw new ExtractionError("The reader's answer had no list of lines.");
  const lines: ExtractedLine[] = [];
  let dropped = 0;
  for (const item of container.data.lines) {
    const parsed = extractedLineSchema.safeParse(item);
    if (parsed.success) lines.push(parsed.data);
    else dropped += 1;
  }
  return { lines, dropped };
}
