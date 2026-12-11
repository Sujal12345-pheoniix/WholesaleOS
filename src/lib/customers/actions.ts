"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { nullIfBlank } from "@/lib/validation/catalog";
import { customerSchema, firstIssueMessage, type CustomerInput } from "@/lib/validation/commerce";

const idSchema = z.uuid();

function customerRow(input: CustomerInput) {
  return {
    name: input.name.trim(),
    phone: nullIfBlank(input.phone),
    gstin: nullIfBlank(input.gstin),
    address: nullIfBlank(input.address),
    notes: nullIfBlank(input.notes),
  };
}

export async function createCustomer(input: CustomerInput): Promise<ActionResult<{ id: string }>> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({ ...customerRow(parsed.data), owner_id: user.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/customers");
  return { ok: true, id: data.id };
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Customer not found." };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .update(customerRow(parsed.data))
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Customer not found." };

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  return { ok: true };
}
