"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createProduct, createVariant } from "@/lib/catalog/actions";
import { userMessageForDbError } from "@/lib/db/errors";
import { extractLines } from "@/lib/documents/extract";
import { suggestVariant, type VariantCandidate } from "@/lib/documents/matching";
import { ExtractionError } from "@/lib/documents/parse";
import {
  deletePrivateDocument,
  fetchDocumentBytes,
  isStorageConfigured,
  resourceTypeFor,
  StorageError,
  uploadPrivateDocument,
} from "@/lib/documents/storage";
import {
  addQuotationItem,
  createQuotation,
  deleteQuotation,
  setQuotationStatus,
} from "@/lib/quotations/actions";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRICE_RE = /^\d{1,12}(\.\d{1,2})?$/;
const QTY_RE = /^\d{1,9}(\.\d{1,3})?$/;

/** Checks the file's first bytes, so a renamed file of another type is refused. */
const SIGNATURES: Record<(typeof ALLOWED_TYPES)[number], (bytes: Buffer) => boolean> = {
  "application/pdf": (b) => b.subarray(0, 4).toString("latin1") === "%PDF",
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  "image/webp": (b) =>
    b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};

const idSchema = z.uuid();

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

type DocumentRow = {
  id: string;
  kind: "dealer_quote" | "own_catalog";
  supplier_id: string | null;
  file_name: string;
  mime_type: string;
  storage_public_id: string;
  status: string;
  quotation_id: string | null;
};

async function loadDocument(supabase: Supabase, id: string): Promise<DocumentRow | null> {
  const { data } = await supabase
    .from("source_documents")
    .select("id, kind, supplier_id, file_name, mime_type, storage_public_id, status, quotation_id")
    .eq("id", id)
    .maybeSingle();
  return (data as DocumentRow | null) ?? null;
}

async function loadCandidates(supabase: Supabase): Promise<VariantCandidate[]> {
  const { data, error } = await supabase
    .from("product_variants")
    .select("id, specification, products(name, is_active)")
    .eq("is_active", true);
  if (error) throw new Error("Could not load products for matching.");
  return (data ?? []).flatMap((row) => {
    const product = row.products as unknown as { name: string; is_active: boolean } | null;
    if (!product?.is_active) return [];
    return [{ id: row.id as string, productName: product.name, specification: row.specification as string }];
  });
}

/**
 * Reads the stored file with Claude and saves the lines for review. Any failure is recorded on the
 * document, so the user can see it and retry; the file itself is kept.
 */
async function extractAndStore(
  supabase: Supabase,
  doc: DocumentRow,
): Promise<{ count: number; skipped: number; error?: string }> {
  await supabase
    .from("source_documents")
    .update({ status: "extracting", error_message: null })
    .eq("id", doc.id);

  try {
    const bytes = await fetchDocumentBytes({ publicId: doc.storage_public_id, mimeType: doc.mime_type });
    const { lines, dropped } = await extractLines({ mimeType: doc.mime_type, bytes });
    const candidates = await loadCandidates(supabase);

    if (lines.length === 0) {
      await supabase
        .from("source_documents")
        .update({ status: "failed", error_message: "No product lines were found in this file." })
        .eq("id", doc.id);
      return { count: 0, skipped: dropped, error: "No product lines were found in this file." };
    }

    const rows = lines.map((line, index) => {
      const suggestion = suggestVariant(line, candidates);
      return {
        document_id: doc.id,
        line_no: index + 1,
        description: line.description,
        specification: line.specification,
        pack_unit: line.pack_unit,
        unit_price: line.unit_price,
        gst_rate: line.gst_rate,
        moq: line.moq,
        notes: line.notes,
        suggested_variant_id: suggestion?.variantId ?? null,
        suggestion_score: suggestion?.score ?? null,
      };
    });

    const { error } = await supabase.from("extracted_lines").insert(rows);
    if (error) throw new Error(userMessageForDbError(error));

    await supabase.from("source_documents").update({ status: "extracted" }).eq("id", doc.id);
    return { count: rows.length, skipped: dropped };
  } catch (caught) {
    const message =
      caught instanceof ExtractionError || caught instanceof StorageError
        ? caught.message
        : "Reading this file failed. Try again.";
    await supabase
      .from("source_documents")
      .update({ status: "failed", error_message: message })
      .eq("id", doc.id);
    return { count: 0, skipped: 0, error: message };
  }
}

/** Stores a dealer's list or the shop's own product list, then reads it. */
export async function uploadPriceList(
  formData: FormData,
): Promise<ActionResult<{ id: string; lines: number; skipped: number; warning?: string }>> {
  const user = await requireUser();
  if (!isStorageConfigured()) {
    return fail("File storage is not set up yet. Ask the administrator to add the Cloudinary keys.");
  }

  const kind = formData.get("kind");
  const supplierRaw = String(formData.get("supplierId") ?? "");
  if (kind !== "dealer_quote" && kind !== "own_catalog") return fail("Choose what this list is.");
  if (kind === "dealer_quote" && !idSchema.safeParse(supplierRaw).success) {
    return fail("Choose the dealer who sent this list.");
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file to upload.");
  if (file.size > MAX_BYTES) return fail("The file is larger than 10 MB. Upload a smaller file.");
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
    return fail("Upload a PDF, JPEG, PNG or WebP file.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type as (typeof ALLOWED_TYPES)[number];
  if (!SIGNATURES[mimeType](bytes)) return fail("The file does not look like the type it claims to be.");

  const documentId = randomUUID();
  const publicId = `${user.id}/documents/${documentId}`;
  const fileName = (file.name.trim() || "price-list").slice(0, 200);

  try {
    await uploadPrivateDocument({ bytes, mimeType, publicId });
  } catch (caught) {
    return fail(caught instanceof StorageError ? caught.message : "Could not upload the file. Try again.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("source_documents").insert({
    id: documentId,
    kind,
    supplier_id: kind === "dealer_quote" ? supplierRaw : null,
    file_name: fileName,
    mime_type: mimeType,
    size_bytes: file.size,
    storage_public_id: publicId,
    storage_resource_type: resourceTypeFor(mimeType),
    status: "uploaded",
  });
  if (error) {
    await deletePrivateDocument({ publicId, mimeType }).catch(() => undefined);
    return fail(userMessageForDbError(error));
  }

  const doc: DocumentRow = {
    id: documentId,
    kind,
    supplier_id: kind === "dealer_quote" ? supplierRaw : null,
    file_name: fileName,
    mime_type: mimeType,
    storage_public_id: publicId,
    status: "uploaded",
    quotation_id: null,
  };
  const result = await extractAndStore(supabase, doc);
  revalidatePath("/price-lists");
  return {
    ok: true,
    id: documentId,
    lines: result.count,
    skipped: result.skipped,
    warning: result.error,
  };
}

/** Reads a failed or not-yet-read list again. The file itself is not uploaded twice. */
export async function retryExtraction(documentId: string): Promise<ActionResult<{ lines: number }>> {
  await requireUser();
  if (!idSchema.safeParse(documentId).success) return fail("Document not found.");
  if (!isStorageConfigured()) return fail("File storage is not set up yet.");

  const supabase = await createClient();
  const doc = await loadDocument(supabase, documentId);
  if (!doc) return fail("Document not found.");
  if (doc.quotation_id || doc.status === "reviewed") return fail("This list has already been saved.");
  if (doc.status !== "failed" && doc.status !== "uploaded")
    return fail("This list is already read. Review its lines.");

  const result = await extractAndStore(supabase, doc);
  revalidatePath(`/price-lists/${documentId}`);
  revalidatePath("/price-lists");
  if (result.error) return fail(result.error);
  return { ok: true, lines: result.count };
}

const reviewRowSchema = z.object({
  id: z.uuid(),
  chosenVariantId: z.union([z.literal(""), z.uuid()]),
  included: z.boolean(),
  unitPrice: z
    .string()
    .trim()
    .refine((v) => v === "" || PRICE_RE.test(v), "Enter a price such as 310 or 310.50."),
  moq: z
    .string()
    .trim()
    .refine((v) => v === "" || QTY_RE.test(v), "Enter a quantity such as 5 or 2.500."),
  gstRate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{1,3}(\.\d{1,2})?$/.test(v), "GST must be a number."),
});
const reviewSchema = z.array(reviewRowSchema).max(500);
export type ReviewRow = z.infer<typeof reviewRowSchema>;

/** Saves the user's choices on each line. Nothing is created in the catalogue or quotations yet. */
export async function saveLineReview(documentId: string, rows: ReviewRow[]): Promise<ActionResult> {
  await requireUser();
  if (!idSchema.safeParse(documentId).success) return fail("Document not found.");
  const parsed = reviewSchema.safeParse(rows);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the lines and try again.");

  const supabase = await createClient();
  const doc = await loadDocument(supabase, documentId);
  if (!doc) return fail("Document not found.");
  if (doc.quotation_id || doc.status === "reviewed") return fail("This list has already been saved.");

  for (const row of parsed.data) {
    const { error } = await supabase
      .from("extracted_lines")
      .update({
        chosen_variant_id: row.chosenVariantId || null,
        included: row.included,
        unit_price: row.unitPrice || null,
        moq: row.moq || null,
        gst_rate: row.gstRate || null,
      })
      .eq("id", row.id)
      .eq("document_id", documentId);
    if (error) return fail(userMessageForDbError(error));
  }
  revalidatePath(`/price-lists/${documentId}`);
  return { ok: true };
}

type LineForImport = {
  id: string;
  chosen_variant_id: string | null;
  unit_price: string | null;
  moq: string | null;
  gst_rate: string | null;
  included: boolean;
  description: string;
};

/**
 * Turns a reviewed dealer list into a received quotation. Each included line with a chosen product
 * and price becomes a quotation line. The quotation is marked received, so it appears in comparisons.
 */
export async function confirmDealerQuote(
  documentId: string,
  input: { quotedOn: string; validUntil: string },
): Promise<ActionResult<{ quotationId: string; added: number; skipped: number }>> {
  await requireUser();
  if (!idSchema.safeParse(documentId).success) return fail("Document not found.");
  if (!DATE_RE.test(input.quotedOn)) return fail("Enter the date the dealer quoted.");
  if (input.validUntil && !DATE_RE.test(input.validUntil)) return fail("Enter a valid 'valid until' date.");

  const supabase = await createClient();
  const doc = await loadDocument(supabase, documentId);
  if (!doc) return fail("Document not found.");
  if (doc.kind !== "dealer_quote" || !doc.supplier_id) return fail("This list is not a dealer quotation.");
  if (doc.quotation_id || doc.status === "reviewed") return fail("This list has already been saved.");
  if (doc.status !== "extracted") return fail("Read the list and review its lines first.");

  const { data } = await supabase
    .from("extracted_lines")
    .select("id, chosen_variant_id, unit_price, moq, gst_rate, included, description")
    .eq("document_id", documentId)
    .order("line_no", { ascending: true });
  const lines = (data ?? []) as LineForImport[];
  const ready = lines.filter((line) => line.included && line.chosen_variant_id && line.unit_price !== null);
  if (ready.length === 0) return fail("Choose a product and enter a price for at least one line.");

  const created = await createQuotation({
    supplierId: doc.supplier_id,
    reference: doc.file_name,
    quotedOn: input.quotedOn,
    validUntil: input.validUntil,
    notes: `Imported from the dealer's list: ${doc.file_name}`,
  });
  if (!created.ok) return fail(created.error);
  const quotationId = created.id;

  let added = 0;
  let firstError: string | null = null;
  for (const line of ready) {
    const result = await addQuotationItem(quotationId, {
      productVariantId: line.chosen_variant_id as string,
      quotedUnitPrice: line.unit_price as string,
      negotiatedUnitPrice: "",
      moq: line.moq ?? "1",
      gstRate: line.gst_rate ?? "0",
      gstIncluded: false,
      freightAmount: "0",
      warrantyMonths: "0",
      notes: "",
    });
    if (result.ok) added += 1;
    else firstError ??= result.error;
  }

  if (added === 0) {
    await deleteQuotation(quotationId);
    return fail(firstError ?? "None of the lines could be saved.");
  }

  const received = await setQuotationStatus(quotationId, "received");
  if (!received.ok) return fail(received.error);

  await supabase
    .from("source_documents")
    .update({ quotation_id: quotationId, status: "reviewed" })
    .eq("id", documentId);
  revalidatePath("/price-lists");
  revalidatePath(`/price-lists/${documentId}`);
  revalidatePath("/quotations");
  revalidatePath("/comparisons");
  return { ok: true, quotationId, added, skipped: ready.length - added };
}

/**
 * Adds the shop's own product list to the catalogue. Lines already linked to a product are left
 * alone; the rest become a product with one variant each.
 */
export async function confirmOwnCatalog(
  documentId: string,
): Promise<ActionResult<{ created: number; skipped: number }>> {
  await requireUser();
  if (!idSchema.safeParse(documentId).success) return fail("Document not found.");

  const supabase = await createClient();
  const doc = await loadDocument(supabase, documentId);
  if (!doc) return fail("Document not found.");
  if (doc.kind !== "own_catalog") return fail("This list is a dealer quotation, not your product list.");
  if (doc.status === "reviewed") return fail("This list has already been saved.");
  if (doc.status !== "extracted") return fail("Read the list and review its lines first.");

  const { data } = await supabase
    .from("extracted_lines")
    .select("id, description, specification, pack_unit, gst_rate, chosen_variant_id, included")
    .eq("document_id", documentId)
    .order("line_no", { ascending: true });
  const lines = (data ?? []) as {
    id: string;
    description: string;
    specification: string | null;
    pack_unit: string | null;
    gst_rate: string | null;
    chosen_variant_id: string | null;
    included: boolean;
  }[];
  const toCreate = lines.filter((line) => line.included && !line.chosen_variant_id);

  let created = 0;
  let skipped = 0;
  for (const line of toCreate) {
    const unit = line.pack_unit?.trim() || "piece";
    const product = await createProduct({
      name: line.description,
      brand: "",
      categoryName: "",
      hsnCode: "",
      gstRate: line.gst_rate ?? "0",
      unitOfMeasure: unit,
      description: `Added from the product list ${doc.file_name}`,
      isActive: true,
    });
    if (!product.ok) {
      skipped += 1;
      continue;
    }
    const variantResult = await createVariant(product.id, {
      specification: line.specification?.trim() || "Standard",
      sku: "",
      packSize: "1",
      packUnit: unit,
    });
    if (!variantResult.ok) {
      skipped += 1;
      continue;
    }
    const { data: variant } = await supabase
      .from("product_variants")
      .select("id")
      .eq("product_id", product.id)
      .limit(1)
      .maybeSingle();
    if (variant) {
      await supabase.from("extracted_lines").update({ chosen_variant_id: variant.id }).eq("id", line.id);
    }
    created += 1;
  }

  await supabase.from("source_documents").update({ status: "reviewed" }).eq("id", documentId);
  revalidatePath("/price-lists");
  revalidatePath(`/price-lists/${documentId}`);
  revalidatePath("/products");
  return { ok: true, created, skipped };
}
