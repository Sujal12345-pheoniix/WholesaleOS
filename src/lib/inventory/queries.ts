import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type StockBalanceRow = {
  product_variant_id: string;
  quantity_on_hand: string;
  value_on_hand: string;
  average_cost: string;
};

export type MovementRow = {
  id: number;
  product_variant_id: string;
  movement_type: "receipt" | "sale" | "sale_return" | "adjustment";
  quantity: string;
  value: string;
  note: string | null;
  occurred_at: string;
};

export async function getInventory(): Promise<{ balances: StockBalanceRow[]; movements: MovementRow[] }> {
  await requireUser();
  const supabase = await createClient();
  const [balances, movements] = await Promise.all([
    supabase
      .from("stock_balances")
      .select("product_variant_id, quantity_on_hand, value_on_hand, average_cost")
      .order("product_variant_id"),
    supabase
      .from("stock_movements")
      .select("id, product_variant_id, movement_type, quantity, value, note, occurred_at")
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
  ]);
  if (balances.error || movements.error) throw new Error("Could not load stock. Refresh to try again.");
  return {
    balances: (balances.data ?? []) as unknown as StockBalanceRow[],
    movements: (movements.data ?? []) as unknown as MovementRow[],
  };
}
