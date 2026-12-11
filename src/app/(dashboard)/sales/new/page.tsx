import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SaleOrderForm } from "@/components/sales/sale-forms";
import { listCustomerOptions } from "@/lib/options";

export default async function NewSalePage() {
  const customers = await listCustomerOptions();

  return (
    <>
      <PageHeader title="New sale" description="Pick the customer. You add the goods on the next screen." />
      {customers.length === 0 ? (
        <EmptyState
          title="Add a customer first"
          description="Every sale is recorded against a customer."
          action={
            <Link href="/customers/new" className="text-sm font-medium underline underline-offset-4">
              Add a customer
            </Link>
          }
        />
      ) : (
        <SaleOrderForm customers={customers} />
      )}
    </>
  );
}
