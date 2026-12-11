import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { compareVariants, type VariantComparison, type OfferSource } from "./compare";

type OfferRow = {
  id: string;
  product_variant_id: string;
  item_description: string;
  quoted_unit_price: string;
  negotiated_unit_price: string | null;
  moq: string;
  gst_rate: string;
  gst_included: boolean;
  freight_amount: string;
  warranty_months: number;
  quotations: {
    id: string;
    quoted_on: string;
    valid_until: string | null;
    status: string;
    supplier_id: string;
    suppliers: { name: string } | null;
  } | null;
};

/**
 * Loads usable offers (received or accepted quotations) and groups them by identical variant.
 * Draft and rejected or expired quotations never take part in a comparison.
 */
export async function loadComparisons(): Promise<VariantComparison[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotation_items")
    .select(
      `id, product_variant_id, item_description, quoted_unit_price, negotiated_unit_price, moq, gst_rate,
       gst_included, freight_amount, warranty_months,
       quotations!inner(id, quoted_on, valid_until, status, supplier_id, suppliers(name))`,
    )
    .in("quotations.status", ["received", "accepted"]);
  if (error) throw new Error("Could not load comparisons. Refresh to try again.");

  const sources: OfferSource[] = (data as unknown as OfferRow[])
    .filter((row) => row.quotations !== null)
    .map((row) => ({
      quotationItemId: row.id,
      supplierId: row.quotations!.supplier_id,
      supplierName: row.quotations!.suppliers?.name ?? "Supplier",
      productVariantId: row.product_variant_id,
      variantLabel: row.item_description,
      quotationId: row.quotations!.id,
      quotedOn: row.quotations!.quoted_on,
      validUntil: row.quotations!.valid_until,
      quotedUnitPrice: row.quoted_unit_price,
      negotiatedUnitPrice: row.negotiated_unit_price,
      moq: row.moq,
      gstRate: row.gst_rate,
      gstIncluded: row.gst_included,
      freightAmount: row.freight_amount,
      warrantyMonths: row.warranty_months,
    }));

  return compareVariants(sources);
}
