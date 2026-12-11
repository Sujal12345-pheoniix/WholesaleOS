import { SupplierForm } from "@/components/forms/supplier-form";
import { PageHeader } from "@/components/ui/page-header";

export default function NewSupplierPage() {
  return (
    <>
      <PageHeader
        title="New supplier"
        description="Add the supplier. You can add contacts on the next screen."
      />
      <SupplierForm
        initial={{ name: "", marketArea: "", gstin: "", paymentTerms: "", notes: "", isActive: true }}
      />
    </>
  );
}
