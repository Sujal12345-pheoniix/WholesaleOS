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
  QUOTATION_STATUS_ACTIONS,
  quotationItemSchema,
  quotationSchema,
  type QuotationInput,
  type QuotationItemInput,
  type QuotationStatusAction,
} from "@/lib/validation/commerce";

const idSchema = z.uuid();
const ATTACHMENT_BUCKET = "supplier-invoices";
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ATTACHMENT_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function quotationRow(input: QuotationInput) {
  return {
    supplier_id: input.supplierId,
    reference: nullIfBlank(input.reference),
    quoted_on: input.quotedOn,
    valid_until: nullIfBlank(input.validUntil),
    notes: nullIfBlank(input.notes),
  };
}

export async function createQuotation(input: QuotationInput): Promise<ActionResult<{ id: string }>> {
  const parsed = quotationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .insert({ ...quotationRow(parsed.data), owner_id: user.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/quotations");
  return { ok: true, id: data.id };
}

export async function updateQuotation(id: string, input: QuotationInput): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Quotation not found." };
  const parsed = quotationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .update(quotationRow(parsed.data))
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Quotation not found." };

  revalidatePath("/quotations");
  revalidatePath(`/quotations/${id}`);
  return { ok: true };
}

export async function deleteQuotation(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Quotation not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Quotation not found." };

  revalidatePath("/quotations");
  return { ok: true };
}

export async function addQuotationItem(
  quotationId: string,
  input: QuotationItemInput,
): Promise<ActionResult> {
  if (!idSchema.safeParse(quotationId).success) return { ok: false, error: "Quotation not found." };
  const parsed = quotationItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();

  // Snapshot the variant's name now, so the history still reads correctly if the product is renamed later.
  const { data: variant, error: variantError } = await supabase
    .from("product_variants")
    .select("specification, pack_size, pack_unit, products(name)")
    .eq("id", parsed.data.productVariantId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (variantError) return { ok: false, error: userMessageForDbError(variantError) };
  if (!variant) return { ok: false, error: "Choose a product that exists." };

  const productName = (variant.products as unknown as { name: string } | null)?.name ?? "Product";
  const description = `${productName} · ${variant.specification as string}`;

  const { error } = await supabase.from("quotation_items").insert({
    owner_id: user.id,
    quotation_id: quotationId,
    product_variant_id: parsed.data.productVariantId,
    item_description: description,
    quoted_unit_price: parsed.data.quotedUnitPrice,
    negotiated_unit_price: nullIfBlank(parsed.data.negotiatedUnitPrice),
    moq: parsed.data.moq,
    gst_rate: parsed.data.gstRate,
    gst_included: parsed.data.gstIncluded,
    freight_amount: parsed.data.freightAmount,
    warranty_months: Number(parsed.data.warrantyMonths),
    notes: nullIfBlank(parsed.data.notes),
  });
  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "This product is already on the quotation. Remove it first to change it." };
    }
    return { ok: false, error: userMessageForDbError(error) };
  }

  revalidatePath(`/quotations/${quotationId}`);
  return { ok: true };
}

export async function removeQuotationItem(quotationId: string, itemId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(itemId).success) return { ok: false, error: "Item not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotation_items")
    .delete()
    .eq("id", itemId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Item not found." };

  revalidatePath(`/quotations/${quotationId}`);
  return { ok: true };
}

export async function setQuotationStatus(id: string, status: QuotationStatusAction): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Quotation not found." };
  if (!QUOTATION_STATUS_ACTIONS.includes(status))
    return { ok: false, error: "That status is not available." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .update({ status })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Quotation not found." };

  revalidatePath("/quotations");
  revalidatePath(`/quotations/${id}`);
  revalidatePath("/comparisons");
  return { ok: true };
}

/**
 * Attaches a photo or PDF of the supplier's invoice or quotation sheet. The file is stored in the
 * private bucket under the owner's folder; the row records where it is. Attachments are evidence,
 * so the app does not delete them.
 */
export async function addQuotationAttachment(quotationId: string, formData: FormData): Promise<ActionResult> {
  if (!idSchema.safeParse(quotationId).success) return { ok: false, error: "Quotation not found." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file to attach." };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "The file is larger than 10 MB." };
  const extension = ATTACHMENT_TYPES[file.type];
  if (!extension) return { ok: false, error: "Attach a PDF, JPEG, PNG or WebP file." };

  const user = await requireUser();
  const supabase = await createClient();

  const { data: owned, error: ownedError } = await supabase
    .from("quotations")
    .select("id")
    .eq("id", quotationId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (ownedError) return { ok: false, error: userMessageForDbError(ownedError) };
  if (!owned) return { ok: false, error: "Quotation not found." };

  const storagePath = `${user.id}/quotations/${quotationId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) return { ok: false, error: "Could not upload the file. Try again." };

  const { error } = await supabase.from("quotation_attachments").insert({
    owner_id: user.id,
    quotation_id: quotationId,
    storage_path: storagePath,
    file_name: file.name.replace(/[\\/]/g, "_").slice(0, 200) || `attachment.${extension}`,
    mime_type: file.type,
    size_bytes: file.size,
  });
  if (error) {
    // Keep storage and records in step: a file with no record is removed.
    await supabase.storage.from(ATTACHMENT_BUCKET).remove([storagePath]);
    return { ok: false, error: userMessageForDbError(error) };
  }

  revalidatePath(`/quotations/${quotationId}`);
  return { ok: true };
}
