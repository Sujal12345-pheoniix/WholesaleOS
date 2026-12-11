"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { adjustStock } from "@/lib/inventory/actions";
import { adjustmentSchema, type AdjustmentInput } from "@/lib/validation/commerce";

export function AdjustmentForm({ variants }: { variants: { id: string; label: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AdjustmentInput>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: { productVariantId: "", quantity: "", note: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    setSuccess(null);
    const result = await adjustStock(values);
    if (result.ok) {
      reset({ productVariantId: "", quantity: "", note: "" });
      setSuccess("Stock adjusted and recorded.");
      router.refresh();
    } else {
      setError(result.error);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      {success && (
        <div className="sm:col-span-2">
          <Alert tone="success">{success}</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormField id="adjProduct" label="Product" error={errors.productVariantId?.message}>
          <Select id="adjProduct" disabled={isSubmitting} {...register("productVariantId")}>
            <option value="">Choose a product</option>
            {variants.map((variant) => (
              <option key={variant.id} value={variant.id}>
                {variant.label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <FormField
        id="adjQty"
        label="Change in units"
        hint="Use a minus sign to reduce, for example -2."
        error={errors.quantity?.message}
      >
        <Input
          id="adjQty"
          inputMode="decimal"
          aria-invalid={Boolean(errors.quantity)}
          disabled={isSubmitting}
          {...register("quantity")}
        />
      </FormField>
      <FormField
        id="adjNote"
        label="Why"
        hint="For example 'damaged in transit' or 'count short'."
        error={errors.note?.message}
      >
        <Input
          id="adjNote"
          aria-invalid={Boolean(errors.note)}
          disabled={isSubmitting}
          {...register("note")}
        />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : "Record adjustment"}
        </Button>
      </div>
    </form>
  );
}
