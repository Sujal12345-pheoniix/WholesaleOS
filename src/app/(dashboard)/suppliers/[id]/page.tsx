import { notFound } from "next/navigation";
import { ContactManager } from "@/components/catalog/contact-manager";
import { SupplierForm } from "@/components/forms/supplier-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getSupplier } from "@/lib/suppliers/queries";

type Props = { params: Promise<{ id: string }> };

export default async function SupplierDetailPage({ params }: Props) {
  const { id } = await params;
  const supplier = await getSupplier(id);
  if (!supplier) notFound();

  return (
    <>
      <PageHeader
        title={supplier.name}
        description={supplier.market_area ?? "No market recorded"}
        actions={supplier.is_active ? <Badge variant="info">Active</Badge> : <Badge>Archived</Badge>}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <SupplierForm
              supplierId={supplier.id}
              initial={{
                name: supplier.name,
                marketArea: supplier.market_area ?? "",
                gstin: supplier.gstin ?? "",
                paymentTerms: supplier.payment_terms ?? "",
                notes: supplier.notes ?? "",
                isActive: supplier.is_active,
              }}
            />
          </CardContent>
        </Card>
        <ContactManager supplierId={supplier.id} contacts={supplier.supplier_contacts} />
      </div>
    </>
  );
}
