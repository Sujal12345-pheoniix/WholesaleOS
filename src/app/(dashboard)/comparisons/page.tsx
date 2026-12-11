import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { loadComparisons } from "@/lib/comparisons/queries";
import type { Offer } from "@/lib/comparisons/compare";
import { formatDate, formatInr, formatQuantity } from "@/lib/money/display";
import { formatRupees } from "@/lib/money/money";
import { todayIso } from "@/lib/dates";

const COLUMNS: Column<Offer>[] = [
  {
    key: "supplier",
    header: "Supplier",
    cell: (offer) => (
      <Link
        href={`/quotations/${offer.quotationId}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {offer.supplierName}
      </Link>
    ),
  },
  { key: "quoted-on", header: "Quoted", cell: (offer) => formatDate(offer.quotedOn) },
  {
    key: "taxable",
    header: "Before GST / unit",
    cell: (offer) => formatInr(formatRupees(offer.taxableUnit)),
    className: "tabular-nums",
  },
  {
    key: "gst",
    header: "With GST / unit",
    cell: (offer) => formatInr(formatRupees(offer.priceWithGst)),
    className: "tabular-nums",
  },
  {
    key: "landed",
    header: "Landed / unit",
    cell: (offer) => <span className="font-medium">{formatInr(formatRupees(offer.landedUnit))}</span>,
    className: "tabular-nums",
  },
  { key: "moq", header: "MOQ", cell: (offer) => formatQuantity(offer.moq), className: "tabular-nums" },
  {
    key: "warranty",
    header: "Warranty",
    cell: (offer) => (offer.warrantyMonths ? `${offer.warrantyMonths} mo` : "—"),
  },
  {
    key: "validity",
    header: "Status",
    cell: (offer) =>
      offer.validUntil && offer.validUntil < todayIso() ? (
        <Badge variant="warning">Validity passed</Badge>
      ) : (
        <Badge variant="info">Current</Badge>
      ),
  },
];

export default async function ComparisonsPage() {
  const groups = await loadComparisons();

  return (
    <>
      <PageHeader
        title="Comparisons"
        description="Identical products only, ranked by landed price per unit: GST included, freight spread over the minimum order."
      />

      {groups.length === 0 ? (
        <EmptyState
          title="Nothing to compare yet"
          description="Mark a quotation as received to include its prices here. Drafts, rejected and expired quotations are never compared."
        />
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <Card key={group.productVariantId}>
              <CardHeader>
                <CardTitle>{group.variantLabel}</CardTitle>
                <CardDescription>
                  {group.best
                    ? `Best: ${group.best.supplierName} at ${formatInr(formatRupees(group.best.landedUnit))} per unit landed`
                    : "No offers"}
                  {group.offers.length === 1 ? " · only one supplier quoted this product" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  caption={`Offers for ${group.variantLabel}`}
                  columns={COLUMNS}
                  rows={group.offers}
                  getRowId={(offer) => offer.quotationItemId}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
