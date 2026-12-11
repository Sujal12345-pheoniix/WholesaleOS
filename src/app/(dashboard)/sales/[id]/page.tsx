import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { PaymentForm } from "@/components/forms/payment-form";
import {
  RemoveSaleLineButton,
  SaleActions,
  SaleLineForm,
  SalesReturnForm,
} from "@/components/sales/sale-forms";
import { formatDate, formatInr, formatQuantity, formatQuantityThousandths } from "@/lib/money/display";
import { formatRupees, parseQuantityThousandths, parseRupees } from "@/lib/money/money";
import { getSale, type SaleLineRow } from "@/lib/sales/queries";
import { listVariantOptions } from "@/lib/options";

type Params = Promise<{ id: string }>;

export default async function SaleDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { sale, net, balance, payments } = await getSale(id);
  if (!sale) notFound();

  const isDraft = sale.status === "draft";
  const isConfirmed = sale.status === "confirmed";
  const variants = isDraft ? await listVariantOptions() : [];
  const netByLine = new Map(net.map((row) => [row.sales_order_item_id, row]));

  const label = (line: SaleLineRow) =>
    line.product_variants
      ? `${line.product_variants.products?.name ?? ""} · ${line.product_variants.specification}`
      : "Product";

  const soldThousandths = (line: SaleLineRow) => parseQuantityThousandths(String(line.quantity));
  const returnedThousandths = (line: SaleLineRow) =>
    line.sales_return_items.reduce((sum, item) => sum + parseQuantityThousandths(String(item.quantity)), 0n);
  const returnable = (line: SaleLineRow) => soldThousandths(line) - returnedThousandths(line);

  const lineColumns: Column<SaleLineRow>[] = [
    { key: "item", header: "Product", cell: (line) => label(line) },
    { key: "sold", header: "Sold", cell: (line) => formatQuantity(line.quantity), className: "tabular-nums" },
    {
      key: "returned",
      header: "Returned",
      cell: (line) => formatQuantityThousandths(returnedThousandths(line)),
      className: "tabular-nums",
    },
    {
      key: "price",
      header: "Price / unit",
      cell: (line) => formatInr(line.unit_price),
      className: "tabular-nums",
    },
    {
      key: "net",
      header: "Net taxable",
      cell: (line) => formatInr(netByLine.get(line.id)?.taxable ?? 0),
      className: "tabular-nums",
    },
    {
      key: "cost",
      header: "Cost of goods",
      cell: (line) => (isDraft ? "—" : formatInr(netByLine.get(line.id)?.cost_of_goods_sold ?? 0)),
      className: "tabular-nums",
    },
    ...(isDraft
      ? [
          {
            key: "remove",
            header: "",
            cell: (line: SaleLineRow) => <RemoveSaleLineButton saleId={sale.id} lineId={line.id} />,
          },
        ]
      : []),
  ];

  const returnLines = sale.sales_order_items
    .filter((line) => returnable(line) > 0n)
    .map((line) => ({
      salesOrderItemId: line.id,
      label: label(line),
      remaining: formatQuantityThousandths(returnable(line)),
    }));

  const grossProfit = balance
    ? parseRupees(String(balance.taxable_total)) - parseRupees(String(balance.cost_of_goods_sold))
    : 0n;

  return (
    <>
      <PageHeader
        title={sale.order_number}
        description={`${sale.customers?.name ?? "Customer"} · ${formatDate(sale.sale_date)}`}
        actions={<Badge variant={sale.status === "cancelled" ? "warning" : "info"}>{sale.status}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Goods</CardTitle>
              <CardDescription>
                {isDraft
                  ? "Add the goods. Stock is not taken out until you confirm."
                  : "Confirmed. Cost is the average cost at the moment of sale."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <DataTable
                caption="Sale lines"
                columns={lineColumns}
                rows={sale.sales_order_items}
                getRowId={(line) => line.id}
                emptyTitle="No goods yet"
                emptyDescription="Add the products and the price you are charging."
              />
              {isDraft && <SaleLineForm saleId={sale.id} variants={variants} />}
            </CardContent>
          </Card>

          {isConfirmed && (
            <Card>
              <CardHeader>
                <CardTitle>Returns</CardTitle>
                <CardDescription>
                  Goods sent back. They return to stock at the cost they left at.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {sale.sales_returns.length === 0 ? (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">No returns recorded.</p>
                ) : (
                  <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                    {sale.sales_returns.map((ret) => (
                      <li key={ret.id} className="py-2">
                        <p className="font-medium">
                          {formatDate(ret.return_date)} · {ret.reason}
                        </p>
                        <p className="text-zinc-600 dark:text-zinc-400">
                          {ret.sales_return_items
                            .map((item) => {
                              const line = sale.sales_order_items.find(
                                (candidate) => candidate.id === item.sales_order_item_id,
                              );
                              return `${formatQuantityThousandths(parseQuantityThousandths(String(item.quantity)))} × ${line ? label(line) : "item"}`;
                            })
                            .join(", ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                {returnLines.length > 0 ? (
                  <SalesReturnForm saleId={sale.id} lines={returnLines} />
                ) : (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Everything sold has been returned.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent>
              <SaleActions saleId={sale.id} status={sale.status} lineCount={sale.sales_order_items.length} />
            </CardContent>
          </Card>

          {isConfirmed && balance && (
            <Card>
              <CardHeader>
                <CardTitle>Amounts</CardTitle>
                <CardDescription>
                  Profit is taken from the cost of goods actually sold, not the selling price.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm">
                  <Row label="Taxable value" value={formatInr(balance.taxable_total)} />
                  <Row label="GST" value={formatInr(balance.gst_total)} />
                  <Row label="Total billed" value={formatInr(balance.grand_total)} strong />
                  <Row label="Received" value={formatInr(balance.paid_total)} />
                  <Row label="Due from customer" value={formatInr(balance.balance)} strong />
                  <Row label="Cost of goods sold" value={formatInr(balance.cost_of_goods_sold)} />
                  <Row label="Gross profit" value={formatInr(formatRupees(grossProfit))} strong />
                </dl>
              </CardContent>
            </Card>
          )}

          {isConfirmed && (
            <Card>
              <CardHeader>
                <CardTitle>Receive payment</CardTitle>
                <CardDescription>
                  Payments are permanent. A mistake is corrected with a new entry.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <PaymentForm
                  kind="sale"
                  recordId={sale.id}
                  outstanding={formatInr(balance?.balance ?? 0)}
                  submitLabel="Record receipt"
                />
                {payments.length > 0 && (
                  <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                    {payments.map((payment) => (
                      <li key={payment.id} className="flex justify-between py-2">
                        <span>
                          {formatDate(payment.paid_on)} · {payment.method.replace("_", " ")}
                          {payment.reference ? ` · ${payment.reference}` : ""}
                        </span>
                        <span className="tabular-nums">{formatInr(payment.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}
