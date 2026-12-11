import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/money/display";
import { listMarketVisits, type VisitListItem } from "@/lib/market-visits/queries";

const COLUMNS: Column<VisitListItem>[] = [
  {
    key: "date",
    header: "Visit",
    cell: (visit) => (
      <Link
        href={`/market-visits/${visit.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {formatDate(visit.visit_date)}
      </Link>
    ),
  },
  { key: "market", header: "Market", cell: (visit) => visit.market_area },
  {
    key: "observations",
    header: "Prices noted",
    cell: (visit) => <span className="tabular-nums">{visit.market_visit_observations.length}</span>,
  },
];

export default async function MarketVisitsPage() {
  const visits = await listMarketVisits();

  return (
    <>
      <PageHeader
        title="Market visits"
        description="What you saw on the ground: prices, quality and notes from each market trip."
        actions={
          <Link href="/market-visits/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New visit
          </Link>
        }
      />
      <DataTable
        caption="Market visits"
        columns={COLUMNS}
        rows={visits}
        getRowId={(visit) => visit.id}
        emptyTitle="No visits recorded"
        emptyDescription="Start a visit when you walk a market, then note the prices as you see them."
      />
    </>
  );
}
