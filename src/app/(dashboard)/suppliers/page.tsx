import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { listSuppliers, type SupplierListItem } from "@/lib/suppliers/queries";

const COLUMNS: Column<SupplierListItem>[] = [
  {
    key: "name",
    header: "Supplier",
    cell: (s) => (
      <Link
        href={`/suppliers/${s.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {s.name}
      </Link>
    ),
  },
  { key: "market", header: "Market", cell: (s) => s.market_area ?? "—" },
  {
    key: "contacts",
    header: "Contacts",
    cell: (s) => <span className="tabular-nums">{s.supplier_contacts.length}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (s) => (s.is_active ? <Badge variant="info">Active</Badge> : <Badge>Archived</Badge>),
  },
];

export default async function SuppliersPage() {
  const suppliers = await listSuppliers();

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Wholesalers and their contacts."
        actions={
          <Link href="/suppliers/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New supplier
          </Link>
        }
      />
      <DataTable
        caption="Suppliers"
        columns={COLUMNS}
        rows={suppliers}
        getRowId={(s) => s.id}
        emptyTitle="No suppliers yet"
        emptyDescription="Add the wholesalers you visit, with their contacts, so their quotations can be recorded."
      />
    </>
  );
}
