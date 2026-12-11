"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { expenseSchema, firstIssueMessage, type ExpenseInput } from "@/lib/validation/commerce";

const idSchema = z.uuid();

export async function createExpense(input: ExpenseInput): Promise<ActionResult> {
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    owner_id: user.id,
    expense_date: parsed.data.expenseDate,
    category: parsed.data.category.trim(),
    description: parsed.data.description.trim(),
    amount: parsed.data.amount,
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/expenses");
  revalidatePath("/reports");
  return { ok: true };
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Expense not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Expense not found." };

  revalidatePath("/expenses");
  revalidatePath("/reports");
  return { ok: true };
}
