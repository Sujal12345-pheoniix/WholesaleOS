/**
 * Suggests which of the shop's product variants an extracted price line refers to.
 *
 * The suggestion is only a starting point: the user confirms every match on the review screen.
 * Matching is by shared words between the line and the variant's name and specification, so
 * "Basmati 5kg bag" and "Basmati rice · 5 kg bag" score highly. Stop words and unit words are
 * ignored, so "bag" and "kg" alone never make two products equivalent.
 */

export type VariantCandidate = { id: string; productName: string; specification: string };

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "the",
  "of",
  "for",
  "with",
  "in",
  "per",
  "pc",
  "pcs",
  "piece",
  "pieces",
  "bag",
  "bags",
  "pack",
  "packet",
  "box",
  "set",
  "no",
  "nos",
  "kg",
  "kgs",
  "g",
  "gm",
  "ltr",
  "litre",
  "mm",
  "cm",
  "m",
]);

/** Lower-cased words of at least two letters or digits, without stop words. */
export function tokenize(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  return [...new Set(words)];
}

/** Share of the line's words found in the candidate, 0 to 1. */
export function similarity(lineText: string, candidateText: string): number {
  const lineWords = tokenize(lineText);
  if (lineWords.length === 0) return 0;
  const candidateWords = new Set(tokenize(candidateText));
  const shared = lineWords.filter((word) => candidateWords.has(word)).length;
  return Math.round((shared / lineWords.length) * 1000) / 1000;
}

export type Suggestion = { variantId: string; score: number } | null;

/** The best candidate at or above the threshold. Returns null when nothing is close enough. */
export function suggestVariant(
  line: { description: string; specification?: string | null },
  candidates: VariantCandidate[],
  threshold = 0.6,
): Suggestion {
  const lineText = [line.description, line.specification ?? ""].join(" ");
  let best: Suggestion = null;
  for (const candidate of candidates) {
    const score = similarity(lineText, `${candidate.productName} ${candidate.specification}`);
    if (score >= threshold && (best === null || score > best.score)) {
      best = { variantId: candidate.id, score };
    }
  }
  return best;
}
