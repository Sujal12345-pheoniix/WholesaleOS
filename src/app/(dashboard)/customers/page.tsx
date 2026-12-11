import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { listCustomers, type CustomerRow } from "@/lib/customers/queries";

const COLUMNS: Column<CustomerRow>[] = [
  {
    key: "name",
    header: "Customer",
    cell: (c) => (
      <Link
        href={`/customers/${c.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {c.name}
      </Link>
    ),
  },
  { key: "phone", header: "Phone", cell: (c) => c.phone ?? "—" },
  { key: "gstin", header: "GSTIN", cell: (c) => c.gstin ?? "—" },
  { key: "address", header: "Address", cell: (c) => c.address ?? "—", className: "max-w-xs" },
];

export default async function CustomersPage() {
  const customers = await listCustomers();

  return (
    <>
      <PageHeader
        title="Customers"
        description="The shops and buyers you sell to."
        actions={
          <Link href="/customers/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New customer
          </Link>
        }
      />
      <DataTable
        caption="Customers"
        columns={COLUMNS}
        rows={customers}
        getRowId={(c) => c.id}
        emptyTitle="No customers yet"
        emptyDescription="Add the shops and buyers you sell to, so every sale is recorded against them."
      />
    </>
  );
}
