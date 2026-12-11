import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { listProducts, type ProductListItem } from "@/lib/catalog/queries";

const COLUMNS: Column<ProductListItem>[] = [
  {
    key: "name",
    header: "Product",
    cell: (p) => (
      <Link
        href={`/products/${p.id}`}
        className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-zinc-100"
      >
        {p.name}
      </Link>
    ),
  },
  { key: "brand", header: "Brand", cell: (p) => p.brand ?? "—" },
  { key: "unit", header: "Unit", cell: (p) => p.unit_of_measure },
  {
    key: "variants",
    header: "Variants",
    cell: (p) => <span className="tabular-nums">{p.product_variants.length}</span>,
  },
  {
    key: "status",
    header: "Status",
    cell: (p) => (p.is_active ? <Badge variant="info">Active</Badge> : <Badge>Archived</Badge>),
  },
];

export default async function ProductsPage() {
  const products = await listProducts();

  return (
    <>
      <PageHeader
        title="Products"
        description="The products and variants you buy and sell."
        actions={
          <Link href="/products/new" className={buttonVariants({ size: "default" })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New product
          </Link>
        }
      />
      <DataTable
        caption="Products"
        columns={COLUMNS}
        rows={products}
        getRowId={(p) => p.id}
        emptyTitle="No products yet"
        emptyDescription="Create your first product, then add its variants so suppliers' quotes can be compared."
      />
    </>
  );
}
