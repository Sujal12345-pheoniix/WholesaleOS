"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { nullIfBlank } from "@/lib/validation/catalog";
import {
  firstIssueMessage,
  returnSchema,
  saleLineSchema,
  saleOrderSchema,
  type ReturnInput,
  type SaleLineInput,
  type SaleOrderInput,
} from "@/lib/validation/commerce";

const idSchema = z.uuid();

function revalidateSale(id: string) {
  revalidatePath("/sales");
  revalidatePath(`/sales/${id}`);
  revalidatePath("/inventory");
  revalidatePath("/reports");
}

export async function createSaleOrder(input: SaleOrderInput): Promise<ActionResult<{ id: string }>> {
  const parsed = saleOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_orders")
    .insert({
      owner_id: user.id,
      customer_id: parsed.data.customerId,
      sale_date: parsed.data.saleDate,
      notes: nullIfBlank(parsed.data.notes),
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/sales");
  return { ok: true, id: data.id };
}

export async function deleteSaleOrder(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Sale not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_orders")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Sale not found." };

  revalidatePath("/sales");
  return { ok: true };
}

export async function addSaleLine(saleId: string, input: SaleLineInput): Promise<ActionResult> {
  if (!idSchema.safeParse(saleId).success) return { ok: false, error: "Sale not found." };
  const parsed = saleLineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("sales_order_items").insert({
    owner_id: user.id,
    sales_order_id: saleId,
    product_variant_id: parsed.data.productVariantId,
    quantity: parsed.data.quantity,
    unit_price: parsed.data.unitPrice,
    gst_rate: parsed.data.gstRate,
  });
  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "This product is already on the sale. Remove that line first to change it.",
      };
    }
    return { ok: false, error: userMessageForDbError(error) };
  }

  revalidatePath(`/sales/${saleId}`);
  return { ok: true };
}

export async function removeSaleLine(saleId: string, lineId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(lineId).success) return { ok: false, error: "Line not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales_order_items")
    .delete()
    .eq("id", lineId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Line not found." };

  revalidatePath(`/sales/${saleId}`);
  return { ok: true };
}

/**
 * Confirms a sale: stock leaves now, valued at the average cost, and the cost is kept on the line.
 * If any line is short of stock, nothing is recorded and the message says which quantity is missing.
 */
export async function confirmSale(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Sale not found." };

  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_sale", { p_sales_order_id: id });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidateSale(id);
  return { ok: true };
}

export async function cancelSale(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Sale not found." };

  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_sale", { p_sales_order_id: id });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidateSale(id);
  return { ok: true };
}

/** Records goods the customer sent back. Stock returns at the cost it left at, and the sale history is kept. */
export async function recordSalesReturn(
  saleId: string,
  input: ReturnInput,
): Promise<ActionResult<{ id: string }>> {
  if (!idSchema.safeParse(saleId).success) return { ok: false, error: "Sale not found." };
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const lines = parsed.data.lines
    .filter((line) => line.quantity !== "")
    .map((line) => ({ salesOrderItemId: line.salesOrderItemId, quantity: line.quantity }));
  if (lines.length === 0) return { ok: false, error: "Enter the quantity returned on at least one line." };

  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_sales_return", {
    p_sales_order_id: saleId,
    p_lines: lines,
    p_reason: parsed.data.reason,
    p_return_date: parsed.data.returnDate,
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidateSale(saleId);
  return { ok: true, id: String(data) };
}
