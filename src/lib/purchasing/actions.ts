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
  purchaseLineSchema,
  purchaseOrderSchema,
  receiptSchema,
  type PurchaseLineInput,
  type PurchaseOrderInput,
  type ReceiptInput,
} from "@/lib/validation/commerce";

const idSchema = z.uuid();

export async function createPurchaseOrder(input: PurchaseOrderInput): Promise<ActionResult<{ id: string }>> {
  const parsed = purchaseOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .insert({
      owner_id: user.id,
      supplier_id: parsed.data.supplierId,
      expected_on: nullIfBlank(parsed.data.expectedOn),
      notes: nullIfBlank(parsed.data.notes),
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/purchases");
  return { ok: true, id: data.id };
}

export async function deletePurchaseOrder(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Order not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Order not found." };

  revalidatePath("/purchases");
  return { ok: true };
}

export async function addPurchaseLine(orderId: string, input: PurchaseLineInput): Promise<ActionResult> {
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: "Order not found." };
  const parsed = purchaseLineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("purchase_order_items").insert({
    owner_id: user.id,
    purchase_order_id: orderId,
    product_variant_id: parsed.data.productVariantId,
    quotation_item_id: nullIfBlank(parsed.data.quotationItemId),
    quantity_ordered: parsed.data.quantity,
    unit_price: parsed.data.unitPrice,
    gst_rate: parsed.data.gstRate,
  });
  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "This product is already on the order. Remove that line first to change it.",
      };
    }
    return { ok: false, error: userMessageForDbError(error) };
  }

  revalidatePath(`/purchases/${orderId}`);
  return { ok: true };
}

export async function removePurchaseLine(orderId: string, lineId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(lineId).success) return { ok: false, error: "Line not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_order_items")
    .delete()
    .eq("id", lineId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Line not found." };

  revalidatePath(`/purchases/${orderId}`);
  return { ok: true };
}

/** Sends the order to the supplier. The database refuses an order with no lines. */
export async function placePurchaseOrder(id: string): Promise<ActionResult> {
  return setOrderStatus(id, "placed");
}

/** Cancels an order. The database refuses once goods have arrived. */
export async function cancelPurchaseOrder(id: string): Promise<ActionResult> {
  return setOrderStatus(id, "cancelled");
}

async function setOrderStatus(id: string, status: "placed" | "cancelled"): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Order not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .update({ status })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Order not found." };

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${id}`);
  return { ok: true };
}

/**
 * Records goods arriving against an order. Stock rises here and only here, at the agreed price.
 * Lines left empty are skipped. The database rejects anything above what is still owed on a line.
 */
export async function receiveGoods(
  orderId: string,
  input: ReceiptInput,
): Promise<ActionResult<{ id: string }>> {
  if (!idSchema.safeParse(orderId).success) return { ok: false, error: "Order not found." };
  const parsed = receiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const lines = parsed.data.lines
    .filter((line) => line.quantity !== "")
    .map((line) => ({ purchaseOrderItemId: line.purchaseOrderItemId, quantity: line.quantity }));
  if (lines.length === 0) return { ok: false, error: "Enter the quantity received on at least one line." };

  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("receive_goods", {
    p_purchase_order_id: orderId,
    p_lines: lines,
    p_received_on: parsed.data.receivedOn,
    p_notes: nullIfBlank(parsed.data.notes),
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/purchases");
  revalidatePath(`/purchases/${orderId}`);
  revalidatePath("/inventory");
  return { ok: true, id: String(data) };
}
