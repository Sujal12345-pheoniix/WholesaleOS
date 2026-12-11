import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type PurchaseOrderListItem = {
  id: string;
  order_number: string;
  status: string;
  order_date: string;
  expected_on: string | null;
  suppliers: { name: string } | null;
  purchase_order_items: { id: string }[];
};

export type PurchaseTotals = {
  purchase_order_id: string;
  grand_total: string;
  paid_total: string;
  balance: string;
};

export async function listPurchaseOrders(): Promise<{
  orders: PurchaseOrderListItem[];
  totals: PurchaseTotals[];
}> {
  await requireUser();
  const supabase = await createClient();
  const [orders, totals] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id, order_number, status, order_date, expected_on, suppliers(name), purchase_order_items(id)")
      .order("order_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("purchase_order_balances").select("purchase_order_id, grand_total, paid_total, balance"),
  ]);
  if (orders.error || totals.error) throw new Error("Could not load purchase orders. Refresh to try again.");
  return {
    orders: (orders.data ?? []) as unknown as PurchaseOrderListItem[],
    totals: (totals.data ?? []) as unknown as PurchaseTotals[],
  };
}

export type PurchaseLineRow = {
  id: string;
  product_variant_id: string;
  quotation_item_id: string | null;
  quantity_ordered: string;
  unit_price: string;
  gst_rate: string;
  product_variants: { specification: string; products: { name: string } | null } | null;
  goods_receipt_items: { quantity_received: string; goods_receipt_id: string }[];
};

export type ReceiptRow = {
  id: string;
  received_on: string;
  notes: string | null;
  goods_receipt_items: { quantity_received: string; unit_cost: string; purchase_order_item_id: string }[];
};

export type PurchaseOrderDetail = {
  id: string;
  order_number: string;
  status: string;
  order_date: string;
  expected_on: string | null;
  notes: string | null;
  supplier_id: string;
  suppliers: { name: string } | null;
  purchase_order_items: PurchaseLineRow[];
  goods_receipts: ReceiptRow[];
};

export async function getPurchaseOrder(id: string): Promise<{
  order: PurchaseOrderDetail | null;
  balance: PurchaseTotals | null;
  payments: { id: string; amount: string; paid_on: string; method: string; reference: string | null }[];
}> {
  await requireUser();
  const supabase = await createClient();
  const [order, balance, payments] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select(
        `id, order_number, status, order_date, expected_on, notes, supplier_id, suppliers(name),
         purchase_order_items(id, product_variant_id, quotation_item_id, quantity_ordered, unit_price, gst_rate,
           product_variants(specification, products(name)), goods_receipt_items(quantity_received, goods_receipt_id)),
         goods_receipts(id, received_on, notes, goods_receipt_items(quantity_received, unit_cost, purchase_order_item_id))`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "purchase_order_items", ascending: true })
      .maybeSingle(),
    supabase
      .from("purchase_order_balances")
      .select("purchase_order_id, grand_total, paid_total, balance")
      .eq("purchase_order_id", id)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("id, amount, paid_on, method, reference")
      .eq("purchase_order_id", id)
      .order("paid_on", { ascending: false }),
  ]);
  if (order.error || balance.error || payments.error)
    throw new Error("Could not load this order. Refresh to try again.");
  return {
    order: (order.data as unknown as PurchaseOrderDetail | null) ?? null,
    balance: (balance.data as unknown as PurchaseTotals | null) ?? null,
    payments: payments.data ?? [],
  };
}

export type SupplierQuoteLine = {
  id: string;
  productVariantId: string;
  label: string;
  price: string;
  gstRate: string;
  moq: string;
};

/** Lines from received or accepted quotations for one supplier, to pre-fill a purchase line. */
export async function listSupplierQuoteLines(supplierId: string): Promise<SupplierQuoteLine[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotation_items")
    .select(
      "id, product_variant_id, item_description, quoted_unit_price, negotiated_unit_price, gst_rate, moq, quotations!inner(supplier_id, quoted_on, status)",
    )
    .eq("quotations.supplier_id", supplierId)
    .in("quotations.status", ["received", "accepted"])
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load quotation prices. Refresh to try again.");

  return (data ?? []).map((row) => ({
    id: row.id as string,
    productVariantId: row.product_variant_id as string,
    label: `${row.item_description as string} · quoted ${(row.quotations as unknown as { quoted_on: string }).quoted_on}`,
    price: (row.negotiated_unit_price ?? row.quoted_unit_price) as string,
    gstRate: row.gst_rate as string,
    moq: row.moq as string,
  }));
}
