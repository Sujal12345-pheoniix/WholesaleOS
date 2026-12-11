import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PriceListUploadForm } from "@/components/price-lists/upload-form";
import { listSourceDocuments, type DocumentListItem } from "@/lib/documents/queries";
import { listSupplierOptions } from "@/lib/options";
import { formatDate } from "@/lib/money/display";

const STATUS_LABEL: Record<string, string> = {
  uploaded: "Uploaded",
  extracting: "Reading",
  extracted: "Ready to review",
  failed: "Could not read",
  reviewed: "Saved",
};

const STATUS_TONE: Record<string, "neutral" | "info" | "warning"> = {
  uploaded: "neutral",
  extracting: "info",
  extracted: "info",
  failed: "warning",
  reviewed: "neutral",
};

const COLUMNS: Column<DocumentListItem>[] = [
  {
    key: "file",
    header: "List",
    cell: (d) => (
      <Link
        href={`/price-lists/${d.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {d.fileName}
      </Link>
    ),
  },
  {
    key: "source",
    header: "From",
    cell: (d) => (d.kind === "own_catalog" ? "My product list" : (d.supplierName ?? "Dealer")),
  },
  { key: "date", header: "Uploaded", cell: (d) => formatDate(d.createdAt.slice(0, 10)) },
  {
    key: "status",
    header: "Status",
    cell: (d) => (
      <Badge variant={STATUS_TONE[d.status] ?? "neutral"}>{STATUS_LABEL[d.status] ?? d.status}</Badge>
    ),
  },
];

export default async function PriceListsPage() {
  const [documents, suppliers] = await Promise.all([listSourceDocuments(), listSupplierOptions()]);

  return (
    <>
      <PageHeader
        title="Price lists"
        description="Upload a dealer's photo or PDF, or your own product list. The lines are read, you check them, and then they go into quotations or your products."
      />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Upload a list</CardTitle>
          <CardDescription>
            Each dealer&apos;s list is saved under that dealer with its date. Nothing is added to your records
            until you review it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PriceListUploadForm suppliers={suppliers} />
        </CardContent>
      </Card>
      <DataTable
        caption="Uploaded price lists"
        columns={COLUMNS}
        rows={documents}
        getRowId={(d) => d.id}
        emptyTitle="No lists yet"
        emptyDescription="Upload your product list first, then each dealer's list. The comparison page then shows every dealer's price for each product."
      />
    </>
  );
}
