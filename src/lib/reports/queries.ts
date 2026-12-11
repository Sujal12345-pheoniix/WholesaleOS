import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type ProfitSummary = {
  taxable_sales: string;
  gst_collected: string;
  cost_of_goods_sold: string;
  gross_profit: string;
  expenses: string;
  net_profit: string;
  receivables: string;
  payables: string;
  stock_value: string;
};

/**
 * Period profit. Computed in the database from confirmed sales and recorded costs, so
 * the figures match the ledger exactly. Gross and net profit are separate figures.
 */
export async function getProfitSummary(from: string, to: string): Promise<ProfitSummary> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("profit_summary", { p_from: from, p_to: to });
  if (error) throw new Error("Could not calculate the report. Refresh to try again.");
  const row = (data as ProfitSummary[] | null)?.[0];
  if (!row) throw new Error("Could not calculate the report. Refresh to try again.");
  return row;
}
