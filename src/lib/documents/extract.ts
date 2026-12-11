import "server-only";

import { ExtractionError, parseModelJson, validateLines, type ExtractedLine } from "@/lib/documents/parse";

/** Reads a price list or product list with Claude. Only the server calls this; the key stays here. */

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-sonnet-5-5";

const PROMPT = `You read a price list or product list from an Indian wholesale market.
Return ONLY a JSON object, with no other text, in this shape:
{"lines":[{"description":"...","specification":"...","pack_unit":"...","unit_price":"123.50","gst_rate":"5","moq":"1","notes":"..."}]}

Rules:
- One line per product or variant. Skip headings, totals and company details.
- "description" is the product name as written. "specification" is size, grade, model, colour or pack, or null.
- "unit_price" is the price per unit in rupees, as a plain decimal string with no rupee sign or commas. If the price is only given per bag, per box or per kg, keep that number and say the unit in "pack_unit" and "notes".
- Use null for anything not shown. Never guess or invent a price.
- "gst_rate" and "moq" are plain numbers as strings, or null.`;

export type DocumentSource = { mimeType: string; bytes: Buffer };

function documentBlock({ mimeType, bytes }: DocumentSource) {
  const data = bytes.toString("base64");
  if (mimeType === "application/pdf") {
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  }
  return { type: "image", source: { type: "base64", media_type: mimeType, data } };
}

export async function extractLines(
  source: DocumentSource,
): Promise<{ lines: ExtractedLine[]; dropped: number }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new ExtractionError(
      "Reading price lists is not configured yet. Ask the administrator to set the AI key.",
    );
  }

  const response = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: 8000,
      messages: [{ role: "user", content: [documentBlock(source), { type: "text", text: PROMPT }] }],
    }),
  });
  if (!response.ok) throw new ExtractionError("The reader could not process this file. Try again later.");

  const body = (await response.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? [])
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("");
  return validateLines(parseModelJson(text));
}
