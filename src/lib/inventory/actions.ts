"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { adjustmentSchema, firstIssueMessage, type AdjustmentInput } from "@/lib/validation/commerce";

/**
 * Manual stock correction (damage, count difference). It is a stock movement like any other,
 * valued at the current average cost, and it needs an explanation. Stock is never edited directly.
 */
export async function adjustStock(input: AdjustmentInput): Promise<ActionResult> {
  const parsed = adjustmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };
  if (!z.uuid().safeParse(parsed.data.productVariantId).success)
    return { ok: false, error: "Choose a product." };

  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_product_variant_id: parsed.data.productVariantId,
    p_quantity: parsed.data.quantity,
    p_note: parsed.data.note,
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/inventory");
  return { ok: true };
}
