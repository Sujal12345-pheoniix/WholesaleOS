"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { addQuotationItem } from "@/lib/quotations/actions";
import { quotationItemSchema, type QuotationItemInput } from "@/lib/validation/commerce";
import { describedBy, FormField } from "./form-field";

type VariantChoice = { id: string; label: string; gstRate: string };

const EMPTY: QuotationItemInput = {
  productVariantId: "",
  quotedUnitPrice: "",
  negotiatedUnitPrice: "",
  moq: "1",
  gstRate: "0",
  gstIncluded: false,
  freightAmount: "0",
  warrantyMonths: "0",
  notes: "",
};

/** Adds one priced line to a draft quotation. The GST rate defaults from the product. */
export function QuotationItemForm({
  quotationId,
  variants,
}: {
  quotationId: string;
  variants: VariantChoice[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<QuotationItemInput>({ resolver: zodResolver(quotationItemSchema), defaultValues: EMPTY });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await addQuotationItem(quotationId, values);
    if (result.ok) {
      reset(EMPTY);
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

      <div className="sm:col-span-2">
        <FormField id="productVariantId" label="Product" error={errors.productVariantId?.message}>
          <Select
            id="productVariantId"
            aria-invalid={Boolean(errors.productVariantId)}
            aria-describedby={describedBy("productVariantId", Boolean(errors.productVariantId))}
            disabled={isSubmitting}
            {...register("productVariantId", {
              onChange: (event) => {
                const chosen = variants.find((variant) => variant.id === event.target.value);
                if (chosen) setValue("gstRate", chosen.gstRate);
              },
            })}
          >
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
        id="quotedUnitPrice"
        label="Quoted price per unit (₹)"
        hint="Before negotiation."
        error={errors.quotedUnitPrice?.message}
      >
        <Input
          id="quotedUnitPrice"
          inputMode="decimal"
          aria-invalid={Boolean(errors.quotedUnitPrice)}
          disabled={isSubmitting}
          {...register("quotedUnitPrice")}
        />
      </FormField>

      <FormField
        id="negotiatedUnitPrice"
        label="Negotiated price per unit (₹)"
        hint="Optional. Leave empty if nothing was agreed."
        error={errors.negotiatedUnitPrice?.message}
      >
        <Input
          id="negotiatedUnitPrice"
          inputMode="decimal"
          aria-invalid={Boolean(errors.negotiatedUnitPrice)}
          disabled={isSubmitting}
          {...register("negotiatedUnitPrice")}
        />
      </FormField>

      <FormField id="moq" label="Minimum order (units)" error={errors.moq?.message}>
        <Input
          id="moq"
          inputMode="decimal"
          aria-invalid={Boolean(errors.moq)}
          disabled={isSubmitting}
          {...register("moq")}
        />
      </FormField>

      <FormField id="gstRate" label="GST %" error={errors.gstRate?.message}>
        <Input
          id="gstRate"
          inputMode="decimal"
          aria-invalid={Boolean(errors.gstRate)}
          disabled={isSubmitting}
          {...register("gstRate")}
        />
      </FormField>

      <FormField
        id="freightAmount"
        label="Freight for the minimum order (₹)"
        hint="Enter 0 if included."
        error={errors.freightAmount?.message}
      >
        <Input
          id="freightAmount"
          inputMode="decimal"
          aria-invalid={Boolean(errors.freightAmount)}
          disabled={isSubmitting}
          {...register("freightAmount")}
        />
      </FormField>

      <FormField id="warrantyMonths" label="Warranty (months)" error={errors.warrantyMonths?.message}>
        <Input
          id="warrantyMonths"
          inputMode="numeric"
          aria-invalid={Boolean(errors.warrantyMonths)}
          disabled={isSubmitting}
          {...register("warrantyMonths")}
        />
      </FormField>

      <div className="flex items-end">
        <CheckboxField
          id="gstIncluded"
          label="Price already includes GST"
          disabled={isSubmitting}
          {...register("gstIncluded")}
        />
      </div>

      <div className="sm:col-span-2">
        <FormField id="itemNotes" label="Notes" error={errors.notes?.message}>
          <Textarea id="itemNotes" disabled={isSubmitting} {...register("notes")} />
        </FormField>
      </div>

      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding..." : "Add line"}
        </Button>
      </div>
    </form>
  );
}
