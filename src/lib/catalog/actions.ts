"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userMessageForDbError } from "@/lib/db/errors";
import { requireUser } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import {
  nullIfBlank,
  productSchema,
  variantSchema,
  type ProductInput,
  type VariantInput,
} from "@/lib/validation/catalog";

const idSchema = z.uuid();

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the highlighted fields.";
}

/** Finds the owner's category by name (case-insensitive) or creates it. Returns null for a blank name. */
async function resolveCategoryId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  categoryName: string,
): Promise<{ id: string | null; error?: string }> {
  const name = nullIfBlank(categoryName);
  if (!name) return { id: null };

  const { data: existing, error: listError } = await supabase
    .from("categories")
    .select("id, name")
    .eq("owner_id", ownerId);
  if (listError) return { id: null, error: userMessageForDbError(listError) };

  const match = existing?.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (match) return { id: match.id };

  const { data: created, error: insertError } = await supabase
    .from("categories")
    .insert({ owner_id: ownerId, name })
    .select("id")
    .single();
  if (insertError) return { id: null, error: userMessageForDbError(insertError) };
  return { id: created.id };
}

function productRow(input: ProductInput) {
  return {
    name: input.name.trim(),
    brand: nullIfBlank(input.brand),
    hsn_code: nullIfBlank(input.hsnCode),
    gst_rate: nullIfBlank(input.gstRate),
    unit_of_measure: input.unitOfMeasure.trim(),
    description: nullIfBlank(input.description),
    is_active: input.isActive,
  };
}

export async function createProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();

  const category = await resolveCategoryId(supabase, user.id, parsed.data.categoryName);
  if (category.error) return { ok: false, error: category.error };

  const { data, error } = await supabase
    .from("products")
    .insert({ ...productRow(parsed.data), owner_id: user.id, category_id: category.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/products");
  return { ok: true, id: data.id };
}

export async function updateProduct(id: string, input: ProductInput): Promise<ActionResult> {
  const idResult = idSchema.safeParse(id);
  if (!idResult.success) return { ok: false, error: "Product not found." };
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();

  const category = await resolveCategoryId(supabase, user.id, parsed.data.categoryName);
  if (category.error) return { ok: false, error: category.error };

  const { data, error } = await supabase
    .from("products")
    .update({ ...productRow(parsed.data), category_id: category.id })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Product not found." };

  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  return { ok: true };
}

export async function createVariant(productId: string, input: VariantInput): Promise<ActionResult> {
  if (!idSchema.safeParse(productId).success) return { ok: false, error: "Product not found." };
  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();

  // The composite foreign key (product_id, owner_id) also stops a variant landing on someone else's product.
  const { error } = await supabase.from("product_variants").insert({
    owner_id: user.id,
    product_id: productId,
    specification: parsed.data.specification.trim(),
    sku: nullIfBlank(parsed.data.sku),
    pack_size: parsed.data.packSize,
    pack_unit: parsed.data.packUnit.trim(),
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath(`/products/${productId}`);
  return { ok: true };
}

export async function deleteVariant(productId: string, variantId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(variantId).success) return { ok: false, error: "Variant not found." };

  const user = await requireUser();
  const supabase = await createClient();

  // Quotations reference variants with ON DELETE RESTRICT, so a variant in use is refused by the database.
  const { data, error } = await supabase
    .from("product_variants")
    .delete()
    .eq("id", variantId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Variant not found." };

  revalidatePath(`/products/${productId}`);
  return { ok: true };
}
