import { divideRounded, parseQuantityThousandths, parseRupees, type Paise } from "@/lib/money/money";
import { effectiveUnitPrice, splitGst } from "@/lib/quotations/pricing";

/**
 * Supplier offer comparison (CLAUDE.md section 4).
 *
 * Only identical product variants are compared. Each supplier is represented by its most
 * recent usable quotation, so an old price never beats a newer one by accident. The price
 * used is the negotiated price when one exists, otherwise the quoted price.
 *
 * Landed unit price = price per unit including GST + freight spread over the MOQ.
 * Freight is per quotation line; spreading it over the MOQ is the only way to compare
 * offers with different minimum quantities fairly.
 */

export type OfferSource = {
  quotationItemId: string;
  supplierId: string;
  supplierName: string;
  productVariantId: string;
  variantLabel: string;
  quotationId: string;
  quotedOn: string;
  validUntil: string | null;
  quotedUnitPrice: string;
  negotiatedUnitPrice: string | null;
  moq: string;
  gstRate: string;
  gstIncluded: boolean;
  freightAmount: string;
  warrantyMonths: number;
};

export type Offer = OfferSource & {
  /** Price per unit as agreed (negotiated if any), exactly as the supplier stated it. */
  effectiveUnit: Paise;
  /** Price per unit before GST. */
  taxableUnit: Paise;
  /** Price per unit including GST. */
  priceWithGst: Paise;
  /** Price per unit including GST and freight spread over the MOQ. */
  landedUnit: Paise;
};

export function priceOffer(source: OfferSource): Offer {
  const quoted = parseRupees(source.quotedUnitPrice);
  const negotiated = source.negotiatedUnitPrice ? parseRupees(source.negotiatedUnitPrice) : null;
  const effective = effectiveUnitPrice(quoted, negotiated);

  // GST rate "12.5" is 12.5%, which is 1250 basis points (1% = 100).
  const basisPoints = parseRupees(source.gstRate);
  const split = splitGst(effective, Number(basisPoints), source.gstIncluded);

  const moqThousandths = parseQuantityThousandths(source.moq);
  const freight = parseRupees(source.freightAmount);
  // freight per unit = freight / (moq / 1000) = freight * 1000 / moqThousandths, rounded to the paisa.
  const freightPerUnit = divideRounded(freight * 1000n, moqThousandths);

  return {
    ...source,
    effectiveUnit: effective,
    taxableUnit: split.taxableUnit,
    priceWithGst: split.totalUnit,
    landedUnit: split.totalUnit + freightPerUnit,
  };
}

export type VariantComparison = {
  productVariantId: string;
  variantLabel: string;
  /** Latest usable offer per supplier, cheapest landed price first. */
  offers: Offer[];
  /** The cheapest offer. Null only when there are no offers. */
  best: Offer | null;
};

/** Groups offers by identical variant and ranks each group by landed unit price. */
export function compareVariants(sources: OfferSource[]): VariantComparison[] {
  const latestPerSupplier = new Map<string, OfferSource>();
  for (const source of sources) {
    const key = `${source.productVariantId}|${source.supplierId}`;
    const current = latestPerSupplier.get(key);
    if (!current || source.quotedOn > current.quotedOn) {
      latestPerSupplier.set(key, source);
    }
  }

  const byVariant = new Map<string, VariantComparison>();
  for (const source of latestPerSupplier.values()) {
    const group = byVariant.get(source.productVariantId) ?? {
      productVariantId: source.productVariantId,
      variantLabel: source.variantLabel,
      offers: [],
      best: null,
    };
    group.offers.push(priceOffer(source));
    byVariant.set(source.productVariantId, group);
  }

  const groups = [...byVariant.values()].map((group) => {
    const offers = [...group.offers].sort((a, b) => {
      if (a.landedUnit !== b.landedUnit) return a.landedUnit < b.landedUnit ? -1 : 1;
      return a.supplierName.localeCompare(b.supplierName);
    });
    return { ...group, offers, best: offers[0] ?? null };
  });

  return groups.sort((a, b) => a.variantLabel.localeCompare(b.variantLabel));
}
