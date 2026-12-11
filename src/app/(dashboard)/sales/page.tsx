import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatInr } from "@/lib/money/display";
import { listSales, type SaleListItem } from "@/lib/sales/queries";

const STATUS_TONE: Record<string, "neutral" | "info" | "warning"> = {
  draft: "neutral",
  confirmed: "info",
  cancelled: "warning",
};

export default async function SalesPage() {
  const { sales, totals } = await listSales();

  const columns: Column<SaleListItem>[] = [
    {
      key: "number",
      header: "Sale",
      cell: (sale) => (
        <Link
          href={`/sales/${sale.id}`}
          className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
        >
          {sale.order_number}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", cell: (sale) => sale.customers?.name ?? "—" },
    { key: "date", header: "Date", cell: (sale) => formatDate(sale.sale_date) },
    {
      key: "total",
      header: "Total",
      cell: (sale) => formatInr(totals.get(sale.id)?.grand_total ?? 0),
      className: "tabular-nums",
    },
    {
      key: "due",
      header: "Due",
      cell: (sale) => formatInr(totals.get(sale.id)?.balance ?? 0),
      className: "tabular-nums",
    },
    {
      key: "status",
      header: "Status",
      cell: (sale) => <Badge variant={STATUS_TONE[sale.status] ?? "neutral"}>{sale.status}</Badge>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Sales"
        description="Sales to customers. Confirming a sale takes goods out of stock; returns put them back."
        actions={
          <Link href="/sales/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New sale
          </Link>
        }
      />
      <DataTable
        caption="Sales"
        columns={columns}
        rows={sales}
        getRowId={(sale) => sale.id}
        emptyTitle="No sales yet"
        emptyDescription="Create a sale for a customer, add the goods, then confirm it."
      />
    </>
  );
}
