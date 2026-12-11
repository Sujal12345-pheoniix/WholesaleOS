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
import { addObservation } from "@/lib/market-visits/actions";
import { observationSchema, type ObservationInput } from "@/lib/validation/commerce";
import { FormField } from "./form-field";

type Choice = { id: string; label: string };

const EMPTY: ObservationInput = {
  observedItem: "",
  productVariantId: "",
  supplierId: "",
  observedPrice: "",
  qualityRating: "",
  notes: "",
};

/** One price seen at the market. Linking to a product and supplier is optional but makes it comparable. */
export function ObservationForm({
  visitId,
  variants,
  suppliers,
}: {
  visitId: string;
  variants: Choice[];
  suppliers: Choice[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ObservationInput>({ resolver: zodResolver(observationSchema), defaultValues: EMPTY });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await addObservation(visitId, values);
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
        <FormField
          id="observedItem"
          label="What you saw"
          hint="For example '5 kg basmati, loose, 1121 grade'."
          error={errors.observedItem?.message}
        >
          <Input
            id="observedItem"
            aria-invalid={Boolean(errors.observedItem)}
            disabled={isSubmitting}
            {...register("observedItem")}
          />
        </FormField>
      </div>
      <FormField
        id="obsVariant"
        label="Matches a product (optional)"
        error={errors.productVariantId?.message}
      >
        <Select id="obsVariant" disabled={isSubmitting} {...register("productVariantId")}>
          <option value="">Not linked</option>
          {variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="obsSupplier" label="Seller (optional)" error={errors.supplierId?.message}>
        <Select id="obsSupplier" disabled={isSubmitting} {...register("supplierId")}>
          <option value="">Not linked</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="observedPrice" label="Price per unit (₹)" error={errors.observedPrice?.message}>
        <Input
          id="observedPrice"
          inputMode="decimal"
          aria-invalid={Boolean(errors.observedPrice)}
          disabled={isSubmitting}
          {...register("observedPrice")}
        />
      </FormField>
      <FormField id="qualityRating" label="Quality (1 to 5)" error={errors.qualityRating?.message}>
        <Select id="qualityRating" disabled={isSubmitting} {...register("qualityRating")}>
          <option value="">Not rated</option>
          {["1", "2", "3", "4", "5"].map((rating) => (
            <option key={rating} value={rating}>
              {rating}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="sm:col-span-2">
        <FormField id="obsNotes" label="Notes" error={errors.notes?.message}>
          <Textarea id="obsNotes" disabled={isSubmitting} {...register("notes")} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding..." : "Add observation"}
        </Button>
      </div>
    </form>
  );
}
