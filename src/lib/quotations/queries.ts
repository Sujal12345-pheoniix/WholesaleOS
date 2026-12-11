import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type QuotationListItem = {
  id: string;
  reference: string | null;
  quoted_on: string;
  valid_until: string | null;
  status: string;
  suppliers: { name: string } | null;
  quotation_items: { id: string }[];
};

export async function listQuotations(): Promise<QuotationListItem[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .select("id, reference, quoted_on, valid_until, status, suppliers(name), quotation_items(id)")
    .order("quoted_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load quotations. Refresh to try again.");
  return (data ?? []) as unknown as QuotationListItem[];
}

export type QuotationItemRow = {
  id: string;
  item_description: string;
  quoted_unit_price: string;
  negotiated_unit_price: string | null;
  moq: string;
  gst_rate: string;
  gst_included: boolean;
  freight_amount: string;
  warranty_months: number;
  notes: string | null;
  product_variant_id: string;
};

export type QuotationAttachmentRow = {
  id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
};

export type QuotationDetail = {
  id: string;
  reference: string | null;
  quoted_on: string;
  valid_until: string | null;
  status: string;
  notes: string | null;
  supplier_id: string;
  suppliers: { name: string } | null;
  quotation_items: QuotationItemRow[];
  quotation_attachments: QuotationAttachmentRow[];
};

export async function getQuotation(id: string): Promise<QuotationDetail | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quotations")
    .select(
      `id, reference, quoted_on, valid_until, status, notes, supplier_id, suppliers(name),
       quotation_items(id, item_description, quoted_unit_price, negotiated_unit_price, moq, gst_rate,
         gst_included, freight_amount, warranty_months, notes, product_variant_id),
       quotation_attachments(id, storage_path, file_name, mime_type, size_bytes, uploaded_at)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "quotation_items", ascending: true })
    .maybeSingle();
  if (error) throw new Error("Could not load this quotation. Refresh to try again.");
  return (data as unknown as QuotationDetail | null) ?? null;
}
