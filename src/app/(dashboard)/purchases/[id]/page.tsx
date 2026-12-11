import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { PaymentForm } from "@/components/forms/payment-form";
import { PurchaseLineForm } from "@/components/purchasing/purchase-line-form";
import { ReceiveGoodsForm, type ReceiveLine } from "@/components/purchasing/receive-goods-form";
import { PurchaseOrderActions, RemovePurchaseLineButton } from "@/components/purchasing/order-actions";
import { formatDate, formatInr, formatQuantityThousandths, formatQuantity } from "@/lib/money/display";
import { formatRupees, lineAmount, parseQuantityThousandths, parseRupees } from "@/lib/money/money";
import {
  getPurchaseOrder,
  listSupplierQuoteLines,
  type PurchaseLineRow,
  type ReceiptRow,
} from "@/lib/purchasing/queries";
import { listVariantOptions } from "@/lib/options";

type Params = Promise<{ id: string }>;

export default async function PurchaseOrderDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { order, balance, payments } = await getPurchaseOrder(id);
  if (!order) notFound();

  const isDraft = order.status === "draft";
  const canReceive = order.status === "placed" || order.status === "received_partial";
  const canPay = ["placed", "received_partial", "received"].includes(order.status);
  const [variants, quoteLines] = await Promise.all([
    isDraft ? listVariantOptions() : Promise.resolve([]),
    isDraft ? listSupplierQuoteLines(order.supplier_id) : Promise.resolve([]),
  ]);

  const lineLabel = (line: PurchaseLineRow) =>
    line.product_variants
      ? `${line.product_variants.products?.name ?? ""} · ${line.product_variants.specification}`
      : "Product";

  const receiveLines: ReceiveLine[] = order.purchase_order_items.map((line) => ({
    purchaseOrderItemId: line.id,
    label: lineLabel(line),
    remaining: formatQuantityThousandths(remainingThousandths(line)),
  }));

  const lineColumns: Column<PurchaseLineRow>[] = [
    { key: "item", header: "Product", cell: (line) => lineLabel(line) },
    {
      key: "ordered",
      header: "Ordered",
      cell: (line) => formatQuantity(line.quantity_ordered),
      className: "tabular-nums",
    },
    {
      key: "received",
      header: "Received",
      cell: (line) => formatQuantityThousandths(receivedThousandths(line)),
      className: "tabular-nums",
    },
    {
      key: "price",
      header: "Price / unit",
      cell: (line) => formatInr(line.unit_price),
      className: "tabular-nums",
    },
    { key: "gst", header: "GST", cell: (line) => `${formatQuantity(line.gst_rate)}%` },
    {
      key: "amount",
      header: "Taxable",
      cell: (line) => formatInr(formatRupees(taxableOf(line))),
      className: "tabular-nums",
    },
    ...(isDraft
      ? [
          {
            key: "remove",
            header: "",
            cell: (line: PurchaseLineRow) => <RemovePurchaseLineButton orderId={order.id} lineId={line.id} />,
          },
        ]
      : []),
  ];

  const receiptRows = order.goods_receipts;

  return (
    <>
      <PageHeader
        title={order.order_number}
        description={`${order.suppliers?.name ?? "Supplier"} · ordered ${formatDate(order.order_date)}${
          order.expected_on ? ` · expected ${formatDate(order.expected_on)}` : ""
        }`}
        actions={
          <Badge variant={order.status === "cancelled" ? "warning" : "info"}>
            {order.status.replace("_", " ")}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Lines</CardTitle>
              <CardDescription>
                {isDraft ? "Editable while the order is a draft." : "Locked once the order is placed."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <DataTable
                caption="Order lines"
                columns={lineColumns}
                rows={order.purchase_order_items}
                getRowId={(line) => line.id}
                emptyTitle="No lines yet"
                emptyDescription="Add the products and the agreed prices."
              />
              {isDraft && <PurchaseLineForm orderId={order.id} variants={variants} quoteLines={quoteLines} />}
            </CardContent>
          </Card>

          {canReceive && (
            <Card>
              <CardHeader>
                <CardTitle>Record goods received</CardTitle>
                <CardDescription>
                  Stock rises when you save. Enter only what actually arrived.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReceiveGoodsForm orderId={order.id} lines={receiveLines} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Goods receipts</CardTitle>
            </CardHeader>
            <CardContent>
              {receiptRows.length === 0 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Nothing received yet.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                  {receiptRows.map((receipt) => (
                    <li key={receipt.id} className="py-2">
                      <p className="font-medium">{formatDate(receipt.received_on)}</p>
                      <p className="text-zinc-600 dark:text-zinc-400">
                        {receiptSummary(receipt, order.purchase_order_items, lineLabel)}
                      </p>
                      {receipt.notes && <p className="text-zinc-500">{receipt.notes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent>
              <PurchaseOrderActions
                orderId={order.id}
                status={order.status}
                lineCount={order.purchase_order_items.length}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Amounts</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <Row label="Total with GST" value={formatInr(balance?.grand_total ?? 0)} />
                <Row label="Paid" value={formatInr(balance?.paid_total ?? 0)} />
                <Row label="Still to pay" value={formatInr(balance?.balance ?? 0)} strong />
              </dl>
            </CardContent>
          </Card>

          {canPay && (
            <Card>
              <CardHeader>
                <CardTitle>Pay supplier</CardTitle>
                <CardDescription>
                  Payments are permanent. A mistake is corrected with a new payment.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <PaymentForm
                  kind="purchase"
                  recordId={order.id}
                  outstanding={formatInr(balance?.balance ?? 0)}
                  submitLabel="Record payment"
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

function orderedThousandths(line: PurchaseLineRow): bigint {
  return parseQuantityThousandths(String(line.quantity_ordered));
}

function receivedThousandths(line: PurchaseLineRow): bigint {
  return line.goods_receipt_items.reduce(
    (sum, item) => sum + parseQuantityThousandths(String(item.quantity_received)),
    0n,
  );
}

function remainingThousandths(line: PurchaseLineRow): bigint {
  const remaining = orderedThousandths(line) - receivedThousandths(line);
  return remaining > 0n ? remaining : 0n;
}

/** Taxable value of a line, rounded to the paisa exactly as the database rounds it. */
function taxableOf(line: PurchaseLineRow): bigint {
  return lineAmount(parseRupees(String(line.unit_price)), orderedThousandths(line));
}

function receiptSummary(
  receipt: ReceiptRow,
  lines: PurchaseLineRow[],
  label: (line: PurchaseLineRow) => string,
): string {
  return receipt.goods_receipt_items
    .map((item) => {
      const line = lines.find((candidate) => candidate.id === item.purchase_order_item_id);
      return `${formatQuantityThousandths(parseQuantityThousandths(String(item.quantity_received)))} × ${line ? label(line) : "item"}`;
    })
    .join(", ");
}
