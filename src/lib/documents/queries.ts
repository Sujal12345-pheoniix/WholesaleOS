import "server-only";

import { requireUser } from "@/lib/auth/session";
import { isStorageConfigured, signedDownloadUrl } from "@/lib/documents/storage";
import { listVariantOptions, type VariantOption } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";

export type DocumentKind = "dealer_quote" | "own_catalog";

export type DocumentListItem = {
  id: string;
  kind: DocumentKind;
  status: string;
  fileName: string;
  errorMessage: string | null;
  quotationId: string | null;
  supplierName: string | null;
  createdAt: string;
};

export async function listSourceDocuments(): Promise<DocumentListItem[]> {
  await requireUser();
  const supabase = await createClient();
  const [docsResult, suppliersResult] = await Promise.all([
    supabase
      .from("source_documents")
      .select("id, kind, status, file_name, error_message, quotation_id, supplier_id, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("suppliers").select("id, name"),
  ]);
  if (docsResult.error) throw new Error("Could not load price lists. Refresh to try again.");

  const names = new Map((suppliersResult.data ?? []).map((row) => [row.id as string, row.name as string]));
  return (docsResult.data ?? []).map((row) => ({
    id: row.id as string,
    kind: row.kind as DocumentKind,
    status: row.status as string,
    fileName: row.file_name as string,
    errorMessage: (row.error_message as string | null) ?? null,
    quotationId: (row.quotation_id as string | null) ?? null,
    supplierName: row.supplier_id ? (names.get(row.supplier_id as string) ?? null) : null,
    createdAt: row.created_at as string,
  }));
}

export type LineView = {
  id: string;
  lineNo: number;
  description: string;
  specification: string | null;
  packUnit: string | null;
  unitPrice: string | null;
  gstRate: string | null;
  moq: string | null;
  notes: string | null;
  suggestedVariantId: string | null;
  suggestionScore: number | null;
  chosenVariantId: string | null;
  included: boolean;
};

export type SourceDocumentDetail = {
  id: string;
  kind: DocumentKind;
  status: string;
  fileName: string;
  errorMessage: string | null;
  quotationId: string | null;
  supplierId: string | null;
  supplierName: string | null;
  fileUrl: string | null;
  lines: LineView[];
  variants: VariantOption[];
};

export async function getSourceDocument(id: string): Promise<SourceDocumentDetail | null> {
  await requireUser();
  const supabase = await createClient();

  const { data: doc, error: docError } = await supabase
    .from("source_documents")
    .select(
      "id, kind, status, file_name, mime_type, storage_public_id, error_message, quotation_id, supplier_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (docError) throw new Error("Could not load this price list. Refresh to try again.");
  if (!doc) return null;

  const [linesResult, variants, supplierResult] = await Promise.all([
    supabase
      .from("extracted_lines")
      .select(
        "id, line_no, description, specification, pack_unit, unit_price, gst_rate, moq, notes, suggested_variant_id, suggestion_score, chosen_variant_id, included",
      )
      .eq("document_id", id)
      .order("line_no", { ascending: true }),
    listVariantOptions(),
    doc.supplier_id
      ? supabase
          .from("suppliers")
          .select("name")
          .eq("id", doc.supplier_id as string)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (linesResult.error) throw new Error("Could not load the lines. Refresh to try again.");

  let fileUrl: string | null = null;
  if (isStorageConfigured()) {
    fileUrl = signedDownloadUrl({
      publicId: doc.storage_public_id as string,
      mimeType: doc.mime_type as string,
    });
  }

  return {
    id: doc.id as string,
    kind: doc.kind as DocumentKind,
    status: doc.status as string,
    fileName: doc.file_name as string,
    errorMessage: (doc.error_message as string | null) ?? null,
    quotationId: (doc.quotation_id as string | null) ?? null,
    supplierId: (doc.supplier_id as string | null) ?? null,
    supplierName: (supplierResult.data?.name as string | undefined) ?? null,
    fileUrl,
    variants,
    lines: (linesResult.data ?? []).map((row) => ({
      id: row.id as string,
      lineNo: row.line_no as number,
      description: row.description as string,
      specification: (row.specification as string | null) ?? null,
      packUnit: (row.pack_unit as string | null) ?? null,
      unitPrice: (row.unit_price as string | null) ?? null,
      gstRate: (row.gst_rate as string | null) ?? null,
      moq: (row.moq as string | null) ?? null,
      notes: (row.notes as string | null) ?? null,
      suggestedVariantId: (row.suggested_variant_id as string | null) ?? null,
      suggestionScore: row.suggestion_score === null ? null : Number(row.suggestion_score),
      chosenVariantId: (row.chosen_variant_id as string | null) ?? null,
      included: row.included as boolean,
    })),
  };
}
