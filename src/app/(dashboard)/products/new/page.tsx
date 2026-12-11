import { ProductForm } from "@/components/forms/product-form";
import { PageHeader } from "@/components/ui/page-header";

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="New product"
        description="Add the product. You can add its variants on the next screen."
      />
      <ProductForm
        initial={{
          name: "",
          brand: "",
          categoryName: "",
          hsnCode: "",
          gstRate: "",
          unitOfMeasure: "piece",
          description: "",
          isActive: true,
        }}
      />
    </>
  );
}
