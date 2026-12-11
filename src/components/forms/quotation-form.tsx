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
import { createQuotation, updateQuotation } from "@/lib/quotations/actions";
import { quotationSchema, type QuotationInput } from "@/lib/validation/commerce";
import { describedBy, FormField } from "./form-field";

type SupplierChoice = { id: string; label: string };

export function QuotationForm({
  quotationId,
  suppliers,
  initial,
}: {
  quotationId?: string;
  suppliers: SupplierChoice[];
  initial: QuotationInput;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<QuotationInput>({ resolver: zodResolver(quotationSchema), defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    if (quotationId) {
      const result = await updateQuotation(quotationId, values);
      if (result.ok) router.refresh();
      else setError(result.error);
      return;
    }
    const result = await createQuotation(values);
    if (result.ok) router.push(`/quotations/${result.id}`);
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
            disabled={isSubmitting || Boolean(quotationId)}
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
        id="reference"
        label="Supplier's reference"
        hint="Their quote number, if they gave one."
        error={errors.reference?.message}
      >
        <Input
          id="reference"
          aria-invalid={Boolean(errors.reference)}
          disabled={isSubmitting}
          {...register("reference")}
        />
      </FormField>

      <FormField id="quotedOn" label="Quoted on" error={errors.quotedOn?.message}>
        <Input
          id="quotedOn"
          type="date"
          aria-invalid={Boolean(errors.quotedOn)}
          disabled={isSubmitting}
          {...register("quotedOn")}
        />
      </FormField>

      <FormField id="validUntil" label="Valid until" hint="Optional." error={errors.validUntil?.message}>
        <Input
          id="validUntil"
          type="date"
          aria-invalid={Boolean(errors.validUntil)}
          disabled={isSubmitting}
          {...register("validUntil")}
        />
      </FormField>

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

      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : quotationId ? "Save changes" : "Create draft quotation"}
        </Button>
      </div>
    </form>
  );
}
