import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { listExpensesBetween } from "@/lib/expenses/queries";
import { formatDate, formatInr } from "@/lib/money/display";
import { formatRupees, parseRupees } from "@/lib/money/money";
import { getProfitSummary } from "@/lib/reports/queries";
import { todayIso } from "@/lib/dates";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

type Search = { from?: string; to?: string };

function defaultRange(): { from: string; to: string } {
  const today = todayIso();
  return { from: `${today.slice(0, 8)}01`, to: today };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const defaults = defaultRange();
  const from = params.from && ISO.test(params.from) ? params.from : defaults.from;
  const to = params.to && ISO.test(params.to) ? params.to : defaults.to;
  const rangeValid = from <= to;

  if (!rangeValid) {
    return (
      <>
        <PageHeader title="Reports" description="Profit for a period." />
        <p className="text-sm text-red-700 dark:text-red-300">
          The end date must be on or after the start date.
        </p>
      </>
    );
  }

  const [summary, expenses] = await Promise.all([getProfitSummary(from, to), listExpensesBetween(from, to)]);

  // Expenses grouped by category, summed in paise so no float arithmetic touches money.
  const byCategory = new Map<string, bigint>();
  for (const expense of expenses) {
    byCategory.set(
      expense.category,
      (byCategory.get(expense.category) ?? 0n) + parseRupees(String(expense.amount)),
    );
  }
  const categoryRows = [...byCategory.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) =>
      a.total === b.total ? a.category.localeCompare(b.category) : a.total < b.total ? 1 : -1,
    );

  const taxable = parseRupees(String(summary.taxable_sales));
  const gross = parseRupees(String(summary.gross_profit));
  const marginLabel = taxable > 0n ? percentLabel(gross, taxable) : "—";

  const columns: Column<{ category: string; total: bigint }>[] = [
    { key: "category", header: "Category", cell: (row) => row.category },
    {
      key: "total",
      header: "Amount",
      cell: (row) => formatInr(formatRupees(row.total)),
      className: "tabular-nums",
    },
  ];

  return (
    <>
      <PageHeader
        title="Reports"
        description="Profit for a period. Gross profit is sales less the cost of goods sold. Net profit also takes off expenses."
      />

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor="from" className="text-sm font-medium">
            From
          </label>
          <Input id="from" name="from" type="date" defaultValue={from} className="w-auto" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="to" className="text-sm font-medium">
            To
          </label>
          <Input id="to" name="to" type="date" defaultValue={to} className="w-auto" />
        </div>
        <Button type="submit" variant="outline">
          Show
        </Button>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {formatDate(from)} to {formatDate(to)}
        </p>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sales (before GST)" value={summary.taxable_sales} />
        <Stat label="GST on sales" value={summary.gst_collected} />
        <Stat label="Cost of goods sold" value={summary.cost_of_goods_sold} />
        <Stat label="Gross profit" value={summary.gross_profit} hint={`Margin ${marginLabel}`} strong />
        <Stat label="Expenses" value={summary.expenses} />
        <Stat label="Net profit" value={summary.net_profit} strong />
        <Stat label="Owed by customers" value={summary.receivables} hint="All time, confirmed sales" />
        <Stat label="Owed to suppliers" value={summary.payables} hint="All time, orders not yet paid" />
        <Stat label="Stock value" value={summary.stock_value} hint="At average cost, today" />
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader>
            <CardTitle>Expenses by category</CardTitle>
            <CardDescription>For the selected period.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Expenses by category"
              columns={columns}
              rows={categoryRows}
              getRowId={(row) => row.category}
              emptyTitle="No expenses in this period"
              emptyDescription="Expenses recorded for these dates appear here."
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Stat({
  label,
  value,
  hint,
  strong = false,
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={strong ? "text-2xl tabular-nums" : "text-xl tabular-nums"}>
          {formatInr(value)}
        </CardTitle>
      </CardHeader>
      {hint && (
        <CardContent>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
        </CardContent>
      )}
    </Card>
  );
}

/** Gross margin as a percentage with one decimal, computed in tenths with integers. */
function percentLabel(part: bigint, whole: bigint): string {
  const tenths = (part * 1000n) / whole;
  const negative = tenths < 0n;
  const absolute = negative ? -tenths : tenths;
  return `${negative ? "-" : ""}${absolute / 10n}.${absolute % 10n}%`;
}
