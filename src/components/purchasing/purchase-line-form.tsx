"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { describedBy, FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addPurchaseLine } from "@/lib/purchasing/actions";
import type { SupplierQuoteLine } from "@/lib/purchasing/queries";
import { purchaseLineSchema, type PurchaseLineInput } from "@/lib/validation/commerce";

type VariantChoice = { id: string; label: string };

const EMPTY: PurchaseLineInput = {
  productVariantId: "",
  quotationItemId: "",
  quantity: "",
  unitPrice: "",
  gstRate: "0",
};

/**
 * Adds a line to a draft order. Choosing a quoted line fills in its price, GST and minimum order,
 * so the order records the price the supplier actually agreed to.
 */
export function PurchaseLineForm({
  orderId,
  variants,
  quoteLines,
}: {
  orderId: string;
  variants: VariantChoice[];
  quoteLines: SupplierQuoteLine[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseLineInput>({ resolver: zodResolver(purchaseLineSchema), defaultValues: EMPTY });

  const onQuotePick = (quoteLineId: string) => {
    const line = quoteLines.find((candidate) => candidate.id === quoteLineId);
    setValue("quotationItemId", line ? line.id : "");
    if (!line) return;
    setValue("productVariantId", line.productVariantId);
    setValue("unitPrice", line.price);
    setValue("gstRate", line.gstRate);
    setValue("quantity", line.moq);
  };

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await addPurchaseLine(orderId, values);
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
      {quoteLines.length > 0 && (
        <div className="sm:col-span-2">
          <FormField
            id="quoteLine"
            label="Start from a quoted price (optional)"
            hint="Fills in the price, GST and minimum order."
          >
            <Select
              id="quoteLine"
              disabled={isSubmitting}
              defaultValue=""
              onChange={(event) => onQuotePick(event.target.value)}
            >
              <option value="">Enter manually</option>
              {quoteLines.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.label}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormField id="poProduct" label="Product" error={errors.productVariantId?.message}>
          <Select
            id="poProduct"
            aria-invalid={Boolean(errors.productVariantId)}
            aria-describedby={describedBy("poProduct", Boolean(errors.productVariantId))}
            disabled={isSubmitting}
            {...register("productVariantId")}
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
      <FormField id="poQty" label="Quantity" error={errors.quantity?.message}>
        <Input
          id="poQty"
          inputMode="decimal"
          aria-invalid={Boolean(errors.quantity)}
          disabled={isSubmitting}
          {...register("quantity")}
        />
      </FormField>
      <FormField id="poPrice" label="Agreed price per unit (₹)" error={errors.unitPrice?.message}>
        <Input
          id="poPrice"
          inputMode="decimal"
          aria-invalid={Boolean(errors.unitPrice)}
          disabled={isSubmitting}
          {...register("unitPrice")}
        />
      </FormField>
      <FormField id="poGst" label="GST %" error={errors.gstRate?.message}>
        <Input
          id="poGst"
          inputMode="decimal"
          aria-invalid={Boolean(errors.gstRate)}
          disabled={isSubmitting}
          {...register("gstRate")}
        />
      </FormField>
      <input type="hidden" {...register("quotationItemId")} />
      <div className="flex items-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding..." : "Add line"}
        </Button>
      </div>
    </form>
  );
}
