import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PurchaseOrderForm } from "@/components/forms/purchase-order-form";
import { listSupplierOptions } from "@/lib/options";

export default async function NewPurchaseOrderPage() {
  const suppliers = await listSupplierOptions();

  return (
    <>
      <PageHeader
        title="New purchase order"
        description="Pick the supplier. You add the lines on the next screen."
      />
      {suppliers.length === 0 ? (
        <EmptyState
          title="Add a supplier first"
          description="An order belongs to a supplier."
          action={
            <Link href="/suppliers/new" className="text-sm font-medium underline underline-offset-4">
              Add a supplier
            </Link>
          }
        />
      ) : (
        <PurchaseOrderForm suppliers={suppliers} initial={{ supplierId: "", expectedOn: "", notes: "" }} />
      )}
    </>
  );
}
