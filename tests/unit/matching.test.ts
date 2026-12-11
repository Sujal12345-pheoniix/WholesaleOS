import { describe, expect, it } from "vitest";
import { similarity, suggestVariant, tokenize, type VariantCandidate } from "@/lib/documents/matching";

const CANDIDATES: VariantCandidate[] = [
  { id: "v-basmati", productName: "Basmati rice", specification: "5 kg bag, 1121 grade" },
  { id: "v-sona", productName: "Sona masoori", specification: "5 kg bag" },
  { id: "v-cover-blue", productName: "Mobile cover", specification: "Silicone, blue, Redmi Note 13" },
];

describe("matching extracted lines to product variants", () => {
  it("ignores units and packaging words, so they never make two products equivalent", () => {
    expect(tokenize("5 kg bag")).toEqual([]);
  });

  it("matches a line to the variant it describes", () => {
    const suggestion = suggestVariant({ description: "Basmati 1121 rice", specification: "5kg" }, CANDIDATES);
    expect(suggestion?.variantId).toBe("v-basmati");
  });

  it("does not suggest a product when nothing is close enough", () => {
    expect(suggestVariant({ description: "Steel tiffin box" }, CANDIDATES)).toBeNull();
  });

  it("does not match two products only because they share a pack size", () => {
    // "5 kg bag" is shared by two rice products; the words that identify the product must match.
    const score = similarity("Sona masoori 5 kg", "Basmati rice 5 kg bag, 1121 grade");
    expect(score).toBeLessThan(0.6);
  });

  it("matches a cover by its model and colour", () => {
    const suggestion = suggestVariant({ description: "Silicone cover blue for Redmi Note 13" }, CANDIDATES);
    expect(suggestion?.variantId).toBe("v-cover-blue");
  });

  it("scores zero for a line with no meaningful words", () => {
    expect(similarity("kg bag pcs", "Basmati rice")).toBe(0);
  });
});
