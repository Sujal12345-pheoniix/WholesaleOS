import { describe, expect, it } from "vitest";
import { compareVariants, priceOffer, type OfferSource } from "@/lib/comparisons/compare";
import { formatRupees } from "@/lib/money/money";

const base: OfferSource = {
  quotationItemId: "11111111-1111-4111-8111-111111111111",
  supplierId: "22222222-2222-4222-8222-222222222222",
  supplierName: "Karol Bagh Traders",
  productVariantId: "33333333-3333-4333-8333-333333333333",
  variantLabel: "Basmati · 5 kg bag",
  quotationId: "44444444-4444-4444-8444-444444444444",
  quotedOn: "2026-12-01",
  validUntil: null,
  quotedUnitPrice: "300.00",
  negotiatedUnitPrice: null,
  moq: "10",
  gstRate: "5",
  gstIncluded: false,
  freightAmount: "0",
  warrantyMonths: 0,
};

describe("offer pricing", () => {
  it("uses the negotiated price when one exists", () => {
    const offer = priceOffer({ ...base, negotiatedUnitPrice: "280.00" });
    expect(formatRupees(offer.effectiveUnit)).toBe("280.00");
  });

  it("adds GST on top of a price quoted before tax", () => {
    const offer = priceOffer(base);
    expect(formatRupees(offer.priceWithGst)).toBe("315.00");
  });

  it("backs GST out of a price quoted with tax included", () => {
    const offer = priceOffer({ ...base, quotedUnitPrice: "105.00", gstRate: "5", gstIncluded: true });
    expect(formatRupees(offer.priceWithGst)).toBe("105.00");
    expect(formatRupees(offer.taxableUnit)).toBe("100.00");
  });

  it("spreads freight across the MOQ to make minimum orders comparable", () => {
    // 500 freight over 10 units is 50 per unit.
    const offer = priceOffer({ ...base, gstRate: "0", freightAmount: "500" });
    expect(formatRupees(offer.landedUnit)).toBe("350.00");
  });

  it("rounds freight per unit to the paisa, half away from zero", () => {
    // 100 over 3 units = 33.333... -> 33.33
    const offer = priceOffer({ ...base, gstRate: "0", moq: "3", freightAmount: "100" });
    expect(formatRupees(offer.landedUnit)).toBe("333.33");
  });
});

describe("offer comparison", () => {
  it("never compares different variants with each other", () => {
    const other = {
      ...base,
      productVariantId: "55555555-5555-4555-8555-555555555555",
      variantLabel: "Sona masoori",
    };
    const groups = compareVariants([base, other]);
    expect(groups).toHaveLength(2);
    expect(groups.every((group) => group.offers.length === 1)).toBe(true);
  });

  it("keeps only the latest quotation for each supplier", () => {
    const older = {
      ...base,
      quotationId: "66666666-6666-4666-8666-666666666666",
      quotedOn: "2026-11-01",
      quotedUnitPrice: "200.00",
    };
    const [group] = compareVariants([older, base]);
    expect(group.offers).toHaveLength(1);
    expect(formatRupees(group.offers[0].effectiveUnit)).toBe("300.00");
  });

  it("ranks the cheapest landed price first and names the best offer", () => {
    const cheaper = {
      ...base,
      supplierId: "77777777-7777-4777-8777-777777777777",
      supplierName: "Sadar Bazaar Co",
      quotedUnitPrice: "290.00",
      gstRate: "0",
    };
    const [group] = compareVariants([base, cheaper]);
    expect(group.best?.supplierName).toBe("Sadar Bazaar Co");
    expect(group.offers.map((offer) => offer.supplierName)).toEqual([
      "Sadar Bazaar Co",
      "Karol Bagh Traders",
    ]);
  });

  it("returns nothing when there are no offers", () => {
    expect(compareVariants([])).toEqual([]);
  });
});
