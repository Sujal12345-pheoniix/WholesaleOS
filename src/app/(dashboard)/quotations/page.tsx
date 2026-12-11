import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/money/display";
import { listQuotations, type QuotationListItem } from "@/lib/quotations/queries";
import { todayIso } from "@/lib/dates";

const STATUS_TONE: Record<string, "neutral" | "info" | "warning"> = {
  draft: "neutral",
  received: "info",
  accepted: "info",
  rejected: "warning",
  expired: "warning",
};

const COLUMNS: Column<QuotationListItem>[] = [
  {
    key: "reference",
    header: "Quotation",
    cell: (q) => (
      <Link
        href={`/quotations/${q.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {q.reference ?? "No reference"}
      </Link>
    ),
  },
  { key: "supplier", header: "Supplier", cell: (q) => q.suppliers?.name ?? "—" },
  { key: "quoted", header: "Quoted on", cell: (q) => formatDate(q.quoted_on) },
  {
    key: "valid",
    header: "Valid until",
    cell: (q) =>
      q.valid_until ? (
        <span className={q.valid_until < todayIso() ? "text-amber-700 dark:text-amber-300" : undefined}>
          {formatDate(q.valid_until)}
        </span>
      ) : (
        "—"
      ),
  },
  {
    key: "lines",
    header: "Lines",
    cell: (q) => <span className="tabular-nums">{q.quotation_items.length}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (q) => <Badge variant={STATUS_TONE[q.status] ?? "neutral"}>{q.status}</Badge>,
  },
];

export default async function QuotationsPage() {
  const quotations = await listQuotations();

  return (
    <>
      <PageHeader
        title="Quotations"
        description="Supplier quotations with their prices, kept as history."
        actions={
          <Link href="/quotations/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New quotation
          </Link>
        }
      />
      <DataTable
        caption="Supplier quotations"
        columns={COLUMNS}
        rows={quotations}
        getRowId={(q) => q.id}
        emptyTitle="No quotations yet"
        emptyDescription="Record what each supplier quoted at the market. Quotations are kept as history and never overwritten."
      />
    </>
  );
}
