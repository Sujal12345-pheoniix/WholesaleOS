import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { PriceListUploadForm } from "@/components/price-lists/upload-form";
import { listProducts, type ProductListItem } from "@/lib/catalog/queries";
import { listSupplierOptions } from "@/lib/options";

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
  const [products, suppliers] = await Promise.all([listProducts(), listSupplierOptions()]);

  return (
    <>
      <PageHeader
        title="Products"
        description="The products and variants you buy and sell."
        actions={
          <>
            <Link href="/products/new" className={buttonVariants({ size: "default" })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New product
            </Link>
            <Link href="/price-lists" className={buttonVariants({ variant: "outline", size: "default" })}>
              All price lists
            </Link>
          </>
        }
      />
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Add products from a photo or PDF</CardTitle>
          <CardDescription>
            Upload your product list to create every product in it at once. Upload a dealer&apos;s list to
            record their prices. You check each line before anything is saved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PriceListUploadForm suppliers={suppliers} defaultKind="own_catalog" />
        </CardContent>
      </Card>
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
