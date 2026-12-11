import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { QuotationForm } from "@/components/forms/quotation-form";
import { todayIso } from "@/lib/dates";
import { listSupplierOptions } from "@/lib/options";

export default async function NewQuotationPage() {
  const suppliers = await listSupplierOptions();

  return (
    <>
      <PageHeader
        title="New quotation"
        description="Start a draft, then add the priced lines. Mark it received when the supplier has finished quoting."
      />
      {suppliers.length === 0 ? (
        <EmptyState
          title="Add a supplier first"
          description="A quotation belongs to a supplier. Add the supplier, then come back."
          action={
            <Link href="/suppliers/new" className="text-sm font-medium underline underline-offset-4">
              Add a supplier
            </Link>
          }
        />
      ) : (
        <QuotationForm
          suppliers={suppliers}
          initial={{ supplierId: "", reference: "", quotedOn: todayIso(), validUntil: "", notes: "" }}
        />
      )}
    </>
  );
}
