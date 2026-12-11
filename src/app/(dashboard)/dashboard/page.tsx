import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";

type CountedTable = "products" | "suppliers" | "quotations";

const COUNTED: { label: string; table: CountedTable }[] = [
  { label: "Products", table: "products" },
  { label: "Suppliers", table: "suppliers" },
  { label: "Quotations", table: "quotations" },
];

/**
 * Real row counts, scoped by RLS to the signed-in owner. No money figures are shown
 * until they are computed from recorded data.
 */
async function loadCounts(): Promise<Record<CountedTable, number>> {
  const supabase = await createClient();
  const results = await Promise.all(
    COUNTED.map((c) => supabase.from(c.table).select("id", { count: "exact", head: true })),
  );
  const counts = {} as Record<CountedTable, number>;
  results.forEach((result, index) => {
    const table = COUNTED[index].table;
    if (result.error) throw new Error(`Could not count ${table}. Refresh to try again.`);
    counts[table] = result.count ?? 0;
  });
  return counts;
}

export default async function DashboardPage() {
  let counts: Record<CountedTable, number>;
  try {
    counts = await loadCounts();
  } catch (error) {
    return (
      <>
        <PageHeader title="Dashboard" description="An overview of your procurement workspace." />
        <ErrorState message={error instanceof Error ? error.message : "Could not load the dashboard."} />
      </>
    );
  }

  const total = COUNTED.reduce((sum, c) => sum + counts[c.table], 0);

  return (
    <>
      <PageHeader title="Dashboard" description="An overview of your procurement workspace." />
      <section aria-label="Record counts" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {COUNTED.map((c) => (
          <Card key={c.table}>
            <CardHeader>
              <CardDescription>{c.label}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">{counts[c.table]}</CardTitle>
            </CardHeader>
            <CardContent className="pt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Records you own
            </CardContent>
          </Card>
        ))}
      </section>
      <section aria-label="Getting started" className="mt-6">
        {total === 0 ? (
          <EmptyState
            title="No records yet"
            description="Products, suppliers and quotations will show here once their entry forms are built in the next milestones."
          />
        ) : (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Recent activity will appear here as modules are built.
          </p>
        )}
      </section>
    </>
  );
}
