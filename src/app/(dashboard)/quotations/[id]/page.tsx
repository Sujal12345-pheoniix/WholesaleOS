import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { AttachmentUpload } from "@/components/quotations/attachment-panel";
import { QuotationStatusActions } from "@/components/quotations/quotation-status-actions";
import { RemoveQuotationLineButton } from "@/components/quotations/remove-line-button";
import { QuotationForm } from "@/components/forms/quotation-form";
import { QuotationItemForm } from "@/components/forms/quotation-item-form";
import { formatDate, formatInr, formatQuantity } from "@/lib/money/display";
import { getQuotation, type QuotationItemRow, type QuotationAttachmentRow } from "@/lib/quotations/queries";
import { listSupplierOptions, listVariantOptions } from "@/lib/options";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const STATUS_TONE: Record<string, "neutral" | "info" | "warning"> = {
  draft: "neutral",
  received: "info",
  accepted: "info",
  rejected: "warning",
  expired: "warning",
};

type Params = Promise<{ id: string }>;

export default async function QuotationDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const quotation = await getQuotation(id);
  if (!quotation) notFound();

  const isDraft = quotation.status === "draft";
  const [variants, suppliers] = await Promise.all([
    isDraft ? listVariantOptions() : Promise.resolve([]),
    isDraft ? listSupplierOptions() : Promise.resolve([]),
  ]);
  const attachments = await signedAttachmentLinks(quotation.quotation_attachments);

  const lineColumns: Column<QuotationItemRow>[] = [
    { key: "item", header: "Product", cell: (item) => item.item_description },
    {
      key: "quoted",
      header: "Quoted / unit",
      cell: (item) => formatInr(item.quoted_unit_price),
      className: "tabular-nums",
    },
    {
      key: "negotiated",
      header: "Negotiated / unit",
      cell: (item) => (item.negotiated_unit_price ? formatInr(item.negotiated_unit_price) : "—"),
      className: "tabular-nums",
    },
    { key: "moq", header: "MOQ", cell: (item) => formatQuantity(item.moq), className: "tabular-nums" },
    {
      key: "gst",
      header: "GST",
      cell: (item) => `${formatQuantity(item.gst_rate)}% ${item.gst_included ? "(incl.)" : "(extra)"}`,
    },
    {
      key: "freight",
      header: "Freight",
      cell: (item) => formatInr(item.freight_amount),
      className: "tabular-nums",
    },
    {
      key: "warranty",
      header: "Warranty",
      cell: (item) => (item.warranty_months ? `${item.warranty_months} mo` : "—"),
    },
    ...(isDraft
      ? [
          {
            key: "actions",
            header: "",
            cell: (item: QuotationItemRow) => (
              <RemoveQuotationLineButton quotationId={quotation.id} itemId={item.id} />
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title={quotation.reference ? `Quotation ${quotation.reference}` : "Quotation"}
        description={`${quotation.suppliers?.name ?? "Supplier"} · quoted ${formatDate(quotation.quoted_on)}${
          quotation.valid_until ? ` · valid until ${formatDate(quotation.valid_until)}` : ""
        }`}
        actions={<Badge variant={STATUS_TONE[quotation.status] ?? "neutral"}>{quotation.status}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Priced lines</CardTitle>
              <CardDescription>
                {isDraft
                  ? "Editable while this is a draft. Marking it received locks the prices."
                  : "Locked. Prices are kept as history and cannot be changed."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <DataTable
                caption="Quotation lines"
                columns={lineColumns}
                rows={quotation.quotation_items}
                getRowId={(item) => item.id}
                emptyTitle="No lines yet"
                emptyDescription="Add each product the supplier quoted."
              />
              {isDraft && <QuotationItemForm quotationId={quotation.id} variants={variants} />}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Invoice or quotation sheet</CardTitle>
              <CardDescription>Photos and PDFs are private. Links expire after five minutes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {attachments.length === 0 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Nothing attached yet.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                  {attachments.map((file) => (
                    <li key={file.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="truncate">{file.file_name}</span>
                      {file.url ? (
                        <a
                          href={file.url}
                          className="shrink-0 font-medium underline underline-offset-4"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open
                        </a>
                      ) : (
                        <span className="text-xs text-zinc-500">Link unavailable</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <AttachmentUpload quotationId={quotation.id} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent>
              <QuotationStatusActions
                quotationId={quotation.id}
                status={quotation.status}
                itemCount={quotation.quotation_items.length}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              {isDraft ? (
                <QuotationForm
                  quotationId={quotation.id}
                  suppliers={suppliers}
                  initial={{
                    supplierId: quotation.supplier_id,
                    reference: quotation.reference ?? "",
                    quotedOn: quotation.quoted_on,
                    validUntil: quotation.valid_until ?? "",
                    notes: quotation.notes ?? "",
                  }}
                />
              ) : (
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-zinc-500">Supplier</dt>
                    <dd>{quotation.suppliers?.name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Reference</dt>
                    <dd>{quotation.reference ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Notes</dt>
                    <dd className="whitespace-pre-line">{quotation.notes ?? "—"}</dd>
                  </div>
                </dl>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

async function signedAttachmentLinks(files: QuotationAttachmentRow[]) {
  const supabase = await createClient();
  return Promise.all(
    files.map(async (file) => {
      const { data } = await supabase.storage
        .from("supplier-invoices")
        .createSignedUrl(file.storage_path, 300);
      return { ...file, url: data?.signedUrl ?? null };
    }),
  );
}
