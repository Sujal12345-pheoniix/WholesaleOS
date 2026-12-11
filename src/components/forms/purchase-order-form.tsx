"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createPurchaseOrder } from "@/lib/purchasing/actions";
import { purchaseOrderSchema, type PurchaseOrderInput } from "@/lib/validation/commerce";
import { describedBy, FormField } from "./form-field";

export function PurchaseOrderForm({
  suppliers,
  initial,
}: {
  suppliers: { id: string; label: string }[];
  initial: PurchaseOrderInput;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseOrderInput>({ resolver: zodResolver(purchaseOrderSchema), defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await createPurchaseOrder(values);
    if (result.ok) router.push(`/purchases/${result.id}`);
    else setError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormField id="supplierId" label="Supplier" error={errors.supplierId?.message}>
          <Select
            id="supplierId"
            aria-invalid={Boolean(errors.supplierId)}
            aria-describedby={describedBy("supplierId", Boolean(errors.supplierId))}
            disabled={isSubmitting}
            {...register("supplierId")}
          >
            <option value="">Choose a supplier</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <FormField
        id="expectedOn"
        label="Expected delivery"
        hint="Optional."
        error={errors.expectedOn?.message}
      >
        <Input
          id="expectedOn"
          type="date"
          aria-invalid={Boolean(errors.expectedOn)}
          disabled={isSubmitting}
          {...register("expectedOn")}
        />
      </FormField>
      <div className="sm:col-span-2">
        <FormField id="poNotes" label="Notes" error={errors.notes?.message}>
          <Textarea id="poNotes" disabled={isSubmitting} {...register("notes")} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating..." : "Create draft order"}
        </Button>
      </div>
    </form>
  );
}
