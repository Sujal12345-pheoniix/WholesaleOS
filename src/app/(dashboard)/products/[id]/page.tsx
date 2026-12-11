import { notFound } from "next/navigation";
import { ProductForm } from "@/components/forms/product-form";
import { VariantManager } from "@/components/catalog/variant-manager";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProduct } from "@/lib/catalog/queries";

type Props = { params: Promise<{ id: string }> };

export default async function ProductDetailPage({ params }: Props) {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          product.brand
            ? `${product.brand} · ${product.category?.name ?? "Uncategorised"}`
            : (product.category?.name ?? "Uncategorised")
        }
        actions={product.is_active ? <Badge variant="info">Active</Badge> : <Badge>Archived</Badge>}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <ProductForm
              productId={product.id}
              initial={{
                name: product.name,
                brand: product.brand ?? "",
                categoryName: product.category?.name ?? "",
                hsnCode: product.hsn_code ?? "",
                gstRate: product.gst_rate ?? "",
                unitOfMeasure: product.unit_of_measure,
                description: product.description ?? "",
                isActive: product.is_active,
              }}
            />
          </CardContent>
        </Card>
        <VariantManager productId={product.id} variants={product.product_variants} />
      </div>
    </>
  );
}
