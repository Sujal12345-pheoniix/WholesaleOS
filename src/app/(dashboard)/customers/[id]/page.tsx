import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { CustomerForm } from "@/components/forms/customer-form";
import { getCustomer } from "@/lib/customers/queries";
import { formatDate, formatInr } from "@/lib/money/display";
import { createClient } from "@/lib/supabase/server";

type SaleHistory = {
  id: string;
  order_number: string;
  status: string;
  sale_date: string;
  grand_total: string;
  balance: string;
};

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const customer = await getCustomer(id);
  if (!customer) notFound();

  const supabase = await createClient();
  const { data: sales, error } = await supabase
    .from("sales_orders")
    .select("id, order_number, status, sale_date")
    .eq("customer_id", customer.id)
    .order("sale_date", { ascending: false });
  if (error) throw new Error("Could not load this customer's sales. Refresh to try again.");

  const { data: balances } = await supabase
    .from("sales_order_balances")
    .select("sales_order_id, grand_total, balance");
  const byId = new Map((balances ?? []).map((b) => [b.sales_order_id as string, b]));
  const history: SaleHistory[] = (sales ?? []).map((sale) => ({
    id: sale.id as string,
    order_number: sale.order_number as string,
    status: sale.status as string,
    sale_date: sale.sale_date as string,
    grand_total: String(byId.get(sale.id as string)?.grand_total ?? 0),
    balance: String(byId.get(sale.id as string)?.balance ?? 0),
  }));

  const columns: Column<SaleHistory>[] = [
    {
      key: "number",
      header: "Sale",
      cell: (sale) => (
        <Link href={`/sales/${sale.id}`} className="font-medium underline-offset-4 hover:underline">
          {sale.order_number}
        </Link>
      ),
    },
    { key: "date", header: "Date", cell: (sale) => formatDate(sale.sale_date) },
    { key: "total", header: "Total", cell: (sale) => formatInr(sale.grand_total), className: "tabular-nums" },
    { key: "due", header: "Due", cell: (sale) => formatInr(sale.balance), className: "tabular-nums" },
    {
      key: "status",
      header: "Status",
      cell: (sale) => (
        <Badge variant={sale.status === "cancelled" ? "warning" : "neutral"}>{sale.status}</Badge>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={customer.name}
        description="Edit the details, and see every sale to this customer."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <CustomerForm
              customerId={customer.id}
              initial={{
                name: customer.name,
                phone: customer.phone ?? "",
                gstin: customer.gstin ?? "",
                address: customer.address ?? "",
                notes: customer.notes ?? "",
              }}
            />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sales</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Sales to this customer"
              columns={columns}
              rows={history}
              getRowId={(s) => s.id}
              emptyTitle="No sales yet"
              emptyDescription="Record a sale to this customer and it appears here."
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
