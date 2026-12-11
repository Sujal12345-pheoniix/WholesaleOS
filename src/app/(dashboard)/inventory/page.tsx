import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { AdjustmentForm } from "@/components/inventory/adjustment-form";
import { formatDate, formatInr, formatQuantity } from "@/lib/money/display";
import { getInventory, type MovementRow, type StockBalanceRow } from "@/lib/inventory/queries";
import { listVariantOptions } from "@/lib/options";

const MOVEMENT_LABELS: Record<MovementRow["movement_type"], string> = {
  receipt: "Goods received",
  sale: "Sold",
  sale_return: "Returned by customer",
  adjustment: "Adjustment",
};

export default async function InventoryPage() {
  const [{ balances, movements }, variants] = await Promise.all([getInventory(), listVariantOptions()]);
  const labelFor = new Map(variants.map((variant) => [variant.id, variant.label]));
  const label = (id: string) => labelFor.get(id) ?? "Product (inactive)";

  const stockColumns: Column<StockBalanceRow>[] = [
    { key: "product", header: "Product", cell: (row) => label(row.product_variant_id) },
    {
      key: "qty",
      header: "On hand",
      cell: (row) => formatQuantity(row.quantity_on_hand),
      className: "tabular-nums",
    },
    {
      key: "cost",
      header: "Average cost / unit",
      cell: (row) => formatInr(row.average_cost),
      className: "tabular-nums",
    },
    {
      key: "value",
      header: "Stock value",
      cell: (row) => formatInr(row.value_on_hand),
      className: "tabular-nums",
    },
  ];

  const movementColumns: Column<MovementRow>[] = [
    { key: "when", header: "When", cell: (row) => formatDate(row.occurred_at.slice(0, 10)) },
    { key: "product", header: "Product", cell: (row) => label(row.product_variant_id) },
    {
      key: "type",
      header: "Movement",
      cell: (row) => (
        <Badge variant={row.movement_type === "adjustment" ? "warning" : "neutral"}>
          {MOVEMENT_LABELS[row.movement_type]}
        </Badge>
      ),
    },
    {
      key: "qty",
      header: "Quantity",
      cell: (row) => formatQuantity(row.quantity),
      className: "tabular-nums",
    },
    { key: "value", header: "Value", cell: (row) => formatInr(row.value), className: "tabular-nums" },
    { key: "note", header: "Note", cell: (row) => row.note ?? "—", className: "max-w-xs" },
  ];

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock on hand, valued at average cost. Stock changes only through receipts, sales, returns and recorded adjustments."
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Stock on hand</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Stock on hand"
              columns={stockColumns}
              rows={balances}
              getRowId={(row) => row.product_variant_id}
              emptyTitle="No stock yet"
              emptyDescription="Stock appears here when you record goods received against a purchase order."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Record an adjustment</CardTitle>
            <CardDescription>
              For damage, spoilage or a count difference. The reason is kept with the movement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AdjustmentForm variants={variants.map((v) => ({ id: v.id, label: v.label }))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent movements</CardTitle>
            <CardDescription>The latest 100 movements. Movements are permanent.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Recent stock movements"
              columns={movementColumns}
              rows={movements}
              getRowId={(row) => String(row.id)}
              emptyTitle="No movements yet"
              emptyDescription="Every receipt, sale, return and adjustment appears here."
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
