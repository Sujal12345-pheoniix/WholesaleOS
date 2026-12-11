"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import {
  contactSchema,
  nullIfBlank,
  supplierSchema,
  type ContactInput,
  type SupplierInput,
} from "@/lib/validation/catalog";

const idSchema = z.uuid();

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the highlighted fields.";
}

function supplierRow(input: SupplierInput) {
  return {
    name: input.name.trim(),
    market_area: nullIfBlank(input.marketArea),
    gstin: nullIfBlank(input.gstin),
    payment_terms: nullIfBlank(input.paymentTerms),
    notes: nullIfBlank(input.notes),
    is_active: input.isActive,
  };
}

export async function createSupplier(input: SupplierInput): Promise<ActionResult<{ id: string }>> {
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .insert({ ...supplierRow(parsed.data), owner_id: user.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/suppliers");
  return { ok: true, id: data.id };
}

export async function updateSupplier(id: string, input: SupplierInput): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Supplier not found." };
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update(supplierRow(parsed.data))
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Supplier not found." };

  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${id}`);
  return { ok: true };
}

export async function addContact(supplierId: string, input: ContactInput): Promise<ActionResult> {
  if (!idSchema.safeParse(supplierId).success) return { ok: false, error: "Supplier not found." };
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();

  // Only one primary contact per supplier (partial unique index). Demote the current one first.
  if (parsed.data.isPrimary) {
    const { error: demoteError } = await supabase
      .from("supplier_contacts")
      .update({ is_primary: false })
      .eq("supplier_id", supplierId)
      .eq("owner_id", user.id)
      .eq("is_primary", true);
    if (demoteError) return { ok: false, error: userMessageForDbError(demoteError) };
  }

  const { error } = await supabase.from("supplier_contacts").insert({
    owner_id: user.id,
    supplier_id: supplierId,
    name: parsed.data.name.trim(),
    role: nullIfBlank(parsed.data.role),
    phone: nullIfBlank(parsed.data.phone),
    email: nullIfBlank(parsed.data.email),
    is_primary: parsed.data.isPrimary,
    notes: nullIfBlank(parsed.data.notes),
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath(`/suppliers/${supplierId}`);
  return { ok: true };
}

export async function deleteContact(supplierId: string, contactId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(contactId).success) return { ok: false, error: "Contact not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("supplier_contacts")
    .delete()
    .eq("id", contactId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Contact not found." };

  revalidatePath(`/suppliers/${supplierId}`);
  return { ok: true };
}
