import { notFound } from "next/navigation";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { ObservationForm } from "@/components/forms/observation-form";
import { DeleteObservationButton, DeleteVisitButton } from "@/components/market-visits/visit-row-buttons";
import { getMarketVisit, type ObservationRow } from "@/lib/market-visits/queries";
import { formatDate, formatInr } from "@/lib/money/display";
import { listSupplierOptions, listVariantOptions } from "@/lib/options";

type Params = Promise<{ id: string }>;

export default async function MarketVisitDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [visit, variants, suppliers] = await Promise.all([
    getMarketVisit(id),
    listVariantOptions(),
    listSupplierOptions(),
  ]);
  if (!visit) notFound();

  const columns: Column<ObservationRow>[] = [
    { key: "item", header: "Seen", cell: (row) => row.observed_item },
    {
      key: "product",
      header: "Product",
      cell: (row) =>
        row.product_variants
          ? `${row.product_variants.products?.name ?? ""} · ${row.product_variants.specification}`
          : "—",
    },
    { key: "seller", header: "Seller", cell: (row) => row.suppliers?.name ?? "—" },
    {
      key: "price",
      header: "Price / unit",
      cell: (row) => formatInr(row.observed_price),
      className: "tabular-nums",
    },
    {
      key: "quality",
      header: "Quality",
      cell: (row) => (row.quality_rating ? `${row.quality_rating}/5` : "—"),
    },
    {
      key: "notes",
      header: "Notes",
      cell: (row) => row.notes ?? "—",
      className: "max-w-xs whitespace-pre-line",
    },
    {
      key: "actions",
      header: "",
      cell: (row) => <DeleteObservationButton visitId={visit.id} observationId={row.id} />,
    },
  ];

  return (
    <>
      <PageHeader
        title={visit.market_area}
        description={`Visit on ${formatDate(visit.visit_date)}${visit.notes ? ` · ${visit.notes}` : ""}`}
        actions={<DeleteVisitButton visitId={visit.id} />}
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Prices noted</CardTitle>
            <CardDescription>Link a row to a product to have it compared with quotations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <DataTable
              caption="Observations from this visit"
              columns={columns}
              rows={visit.market_visit_observations}
              getRowId={(row) => row.id}
              emptyTitle="Nothing noted yet"
              emptyDescription="Add each price you saw during this visit."
            />
            <ObservationForm
              visitId={visit.id}
              variants={variants.map((v) => ({ id: v.id, label: v.label }))}
              suppliers={suppliers}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
