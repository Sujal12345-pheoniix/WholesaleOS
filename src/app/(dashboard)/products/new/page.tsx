import { ProductForm } from "@/components/forms/product-form";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="New product"
        description="Add the product. You can add its variants on the next screen."
      />
      <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
        Have a photo or PDF of your products instead?{" "}
        <Link href="/products" className="font-medium underline underline-offset-4">
          Upload it on the Products page
        </Link>{" "}
        and every product in the list is created at once.
      </p>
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
