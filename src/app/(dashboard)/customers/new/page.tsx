import { PageHeader } from "@/components/ui/page-header";
import { CustomerForm } from "@/components/forms/customer-form";

export default function NewCustomerPage() {
  return (
    <>
      <PageHeader
        title="New customer"
        description="Name is required. Add a phone number or GSTIN if you have them."
      />
      <CustomerForm initial={{ name: "", phone: "", gstin: "", address: "", notes: "" }} />
    </>
  );
}
