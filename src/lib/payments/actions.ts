"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { firstIssueMessage, paymentSchema, type PaymentInput } from "@/lib/validation/commerce";
import { nullIfBlank } from "@/lib/validation/catalog";

const idSchema = z.uuid();

/**
 * Records money received from a customer for a confirmed sale, or paid to a supplier for an
 * order. Payments are permanent: a mistake is corrected with a new entry. The database refuses
 * anything above the outstanding balance.
 */
export async function recordPayment(
  target: { kind: "sale" | "purchase"; id: string },
  input: PaymentInput,
): Promise<ActionResult> {
  if (!idSchema.safeParse(target.id).success) return { ok: false, error: "Record not found." };
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const isSale = target.kind === "sale";
  const { error } = await supabase.from("payments").insert({
    owner_id: user.id,
    direction: isSale ? "received" : "paid",
    amount: parsed.data.amount,
    paid_on: parsed.data.paidOn,
    method: parsed.data.method,
    reference: nullIfBlank(parsed.data.reference),
    sales_order_id: isSale ? target.id : null,
    purchase_order_id: isSale ? null : target.id,
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/reports");
  if (isSale) {
    revalidatePath(`/sales/${target.id}`);
    revalidatePath("/sales");
  } else {
    revalidatePath(`/purchases/${target.id}`);
    revalidatePath("/purchases");
  }
  return { ok: true };
}
