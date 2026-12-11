"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createProduct, updateProduct } from "@/lib/catalog/actions";
import { productSchema, type ProductInput } from "@/lib/validation/catalog";
import { describedBy, FormField } from "./form-field";

type ProductFormProps = {
  /** Present when editing an existing product. Absent when creating one. */
  productId?: string;
  initial: ProductInput;
};

export function ProductForm({ productId, initial }: ProductFormProps) {
  const router = useRouter();
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: initial,
  });

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null);
    if (productId) {
      const result = await updateProduct(productId, values);
      if (result.ok) {
        reset(values);
        setStatus({ tone: "success", message: "Product saved." });
        router.refresh();
      } else {
        setStatus({ tone: "error", message: result.error });
      }
      return;
    }

    const result = await createProduct(values);
    if (result.ok) {
      router.push(`/products/${result.id}`);
    } else {
      setStatus({ tone: "error", message: result.error });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {status && (
        <div className="sm:col-span-2">
          <Alert tone={status.tone === "success" ? "success" : "error"}>{status.message}</Alert>
        </div>
      )}

      <div className="sm:col-span-2">
        <FormField id="name" label="Product name" error={errors.name?.message}>
          <Input
            id="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name", Boolean(errors.name))}
            disabled={isSubmitting}
            {...register("name")}
          />
        </FormField>
      </div>

      <FormField id="brand" label="Brand" error={errors.brand?.message}>
        <Input
          id="brand"
          aria-invalid={Boolean(errors.brand)}
          disabled={isSubmitting}
          {...register("brand")}
        />
      </FormField>

      <FormField
        id="categoryName"
        label="Category"
        hint="Type a new name to create it."
        error={errors.categoryName?.message}
      >
        <Input
          id="categoryName"
          aria-invalid={Boolean(errors.categoryName)}
          disabled={isSubmitting}
          {...register("categoryName")}
        />
      </FormField>

      <FormField id="unitOfMeasure" label="Unit of measure" error={errors.unitOfMeasure?.message}>
        <Input
          id="unitOfMeasure"
          aria-invalid={Boolean(errors.unitOfMeasure)}
          disabled={isSubmitting}
          {...register("unitOfMeasure")}
        />
      </FormField>

      <FormField
        id="hsnCode"
        label="HSN code"
        hint="4 to 8 digits. Optional."
        error={errors.hsnCode?.message}
      >
        <Input
          id="hsnCode"
          inputMode="numeric"
          aria-invalid={Boolean(errors.hsnCode)}
          disabled={isSubmitting}
          {...register("hsnCode")}
        />
      </FormField>

      <FormField
        id="gstRate"
        label="GST rate (%)"
        hint="For example 5 or 18. Optional."
        error={errors.gstRate?.message}
      >
        <Input
          id="gstRate"
          inputMode="decimal"
          aria-invalid={Boolean(errors.gstRate)}
          disabled={isSubmitting}
          {...register("gstRate")}
        />
      </FormField>

      <div className="sm:col-span-2">
        <FormField id="description" label="Description" error={errors.description?.message}>
          <Textarea
            id="description"
            aria-invalid={Boolean(errors.description)}
            disabled={isSubmitting}
            {...register("description")}
          />
        </FormField>
      </div>

      <div className="sm:col-span-2">
        <CheckboxField
          id="isActive"
          label="Active (shown when buying and selling)"
          disabled={isSubmitting}
          {...register("isActive")}
        />
      </div>

      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting || (Boolean(productId) && !isDirty)}>
          {isSubmitting ? "Saving..." : productId ? "Save changes" : "Create product"}
        </Button>
      </div>
    </form>
  );
}
