import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type ExpenseRow = {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: string;
};

export async function listRecentExpenses(limit = 200): Promise<ExpenseRow[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("id, expense_date, category, description, amount")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Could not load expenses. Refresh to try again.");
  return data ?? [];
}

export async function listExpensesBetween(from: string, to: string): Promise<ExpenseRow[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .select("id, expense_date, category, description, amount")
    .gte("expense_date", from)
    .lte("expense_date", to);
  if (error) throw new Error("Could not load expenses. Refresh to try again.");
  return data ?? [];
}
