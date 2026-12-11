import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type SaleListItem = {
  id: string;
  order_number: string;
  status: string;
  sale_date: string;
  customers: { name: string } | null;
};

export async function listSales(): Promise<{
  sales: SaleListItem[];
  totals: Map<string, { grand_total: string; balance: string }>;
}> {
  await requireUser();
  const supabase = await createClient();
  const [sales, balances] = await Promise.all([
    supabase
      .from("sales_orders")
      .select("id, order_number, status, sale_date, customers(name)")
      .order("sale_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("sales_order_balances").select("sales_order_id, grand_total, balance"),
  ]);
  if (sales.error || balances.error) throw new Error("Could not load sales. Refresh to try again.");

  const totals = new Map<string, { grand_total: string; balance: string }>();
  for (const row of balances.data ?? []) {
    totals.set(row.sales_order_id as string, {
      grand_total: String(row.grand_total),
      balance: String(row.balance),
    });
  }
  return { sales: (sales.data ?? []) as unknown as SaleListItem[], totals };
}

export type SaleLineRow = {
  id: string;
  product_variant_id: string;
  quantity: string;
  unit_price: string;
  gst_rate: string;
  unit_cost: string;
  product_variants: { specification: string; products: { name: string } | null } | null;
  sales_return_items: { quantity: string }[];
};

export type NetLine = {
  sales_order_item_id: string;
  quantity_returned: string | null;
  quantity_net: string;
  taxable: string;
  gst: string;
  cost_of_goods_sold: string;
};

export type ReturnRow = {
  id: string;
  return_date: string;
  reason: string;
  sales_return_items: { quantity: string; sales_order_item_id: string; unit_price: string }[];
};

export type SaleDetail = {
  id: string;
  order_number: string;
  status: string;
  sale_date: string;
  notes: string | null;
  customer_id: string;
  customers: { name: string } | null;
  sales_order_items: SaleLineRow[];
  sales_returns: ReturnRow[];
};

export type SaleBalance = {
  grand_total: string;
  paid_total: string;
  balance: string;
  taxable_total: string;
  gst_total: string;
  cost_of_goods_sold: string;
};

export async function getSale(id: string): Promise<{
  sale: SaleDetail | null;
  net: NetLine[];
  balance: SaleBalance | null;
  payments: { id: string; amount: string; paid_on: string; method: string; reference: string | null }[];
}> {
  await requireUser();
  const supabase = await createClient();
  const [sale, net, balance, payments] = await Promise.all([
    supabase
      .from("sales_orders")
      .select(
        `id, order_number, status, sale_date, notes, customer_id, customers(name),
         sales_order_items(id, product_variant_id, quantity, unit_price, gst_rate, unit_cost,
           product_variants(specification, products(name)), sales_return_items(quantity)),
         sales_returns(id, return_date, reason, sales_return_items(quantity, sales_order_item_id, unit_price))`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "sales_order_items", ascending: true })
      .maybeSingle(),
    supabase
      .from("sales_order_lines_net")
      .select("sales_order_item_id, quantity_returned, quantity_net, taxable, gst, cost_of_goods_sold")
      .eq("sales_order_id", id),
    supabase
      .from("sales_order_balances")
      .select("grand_total, paid_total, balance, taxable_total, gst_total, cost_of_goods_sold")
      .eq("sales_order_id", id)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("id, amount, paid_on, method, reference")
      .eq("sales_order_id", id)
      .order("paid_on", { ascending: false }),
  ]);
  if (sale.error || net.error || balance.error || payments.error) {
    throw new Error("Could not load this sale. Refresh to try again.");
  }
  return {
    sale: (sale.data as unknown as SaleDetail | null) ?? null,
    net: (net.data ?? []) as unknown as NetLine[],
    balance: (balance.data as unknown as SaleBalance | null) ?? null,
    payments: payments.data ?? [],
  };
}
