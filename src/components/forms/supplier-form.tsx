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
import { createSupplier, updateSupplier } from "@/lib/suppliers/actions";
import { supplierSchema, type SupplierInput } from "@/lib/validation/catalog";
import { describedBy, FormField } from "./form-field";

type SupplierFormProps = {
  supplierId?: string;
  initial: SupplierInput;
};

export function SupplierForm({ supplierId, initial }: SupplierFormProps) {
  const router = useRouter();
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SupplierInput>({
    resolver: zodResolver(supplierSchema),
    defaultValues: initial,
  });

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null);
    if (supplierId) {
      const result = await updateSupplier(supplierId, values);
      if (result.ok) {
        reset(values);
        setStatus({ tone: "success", message: "Supplier saved." });
        router.refresh();
      } else {
        setStatus({ tone: "error", message: result.error });
      }
      return;
    }

    const result = await createSupplier(values);
    if (result.ok) {
      router.push(`/suppliers/${result.id}`);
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
        <FormField id="name" label="Supplier name" error={errors.name?.message}>
          <Input
            id="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name", Boolean(errors.name))}
            disabled={isSubmitting}
            {...register("name")}
          />
        </FormField>
      </div>

      <FormField
        id="marketArea"
        label="Market area"
        hint="For example Karol Bagh."
        error={errors.marketArea?.message}
      >
        <Input
          id="marketArea"
          aria-invalid={Boolean(errors.marketArea)}
          disabled={isSubmitting}
          {...register("marketArea")}
        />
      </FormField>

      <FormField id="gstin" label="GSTIN" hint="15 characters. Optional." error={errors.gstin?.message}>
        <Input
          id="gstin"
          autoCapitalize="characters"
          aria-invalid={Boolean(errors.gstin)}
          disabled={isSubmitting}
          {...register("gstin")}
        />
      </FormField>

      <div className="sm:col-span-2">
        <FormField id="paymentTerms" label="Payment terms" error={errors.paymentTerms?.message}>
          <Input
            id="paymentTerms"
            aria-invalid={Boolean(errors.paymentTerms)}
            disabled={isSubmitting}
            {...register("paymentTerms")}
          />
        </FormField>
      </div>

      <div className="sm:col-span-2">
        <FormField id="notes" label="Notes" error={errors.notes?.message}>
          <Textarea
            id="notes"
            aria-invalid={Boolean(errors.notes)}
            disabled={isSubmitting}
            {...register("notes")}
          />
        </FormField>
      </div>

      <div className="sm:col-span-2">
        <CheckboxField
          id="isActive"
          label="Active (available for quotations and purchases)"
          disabled={isSubmitting}
          {...register("isActive")}
        />
      </div>

      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting || (Boolean(supplierId) && !isDirty)}>
          {isSubmitting ? "Saving..." : supplierId ? "Save changes" : "Create supplier"}
        </Button>
      </div>
    </form>
  );
}
