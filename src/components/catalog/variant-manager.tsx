"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { createVariant, deleteVariant } from "@/lib/catalog/actions";
import { variantSchema, type VariantInput } from "@/lib/validation/catalog";
import { describedBy, FormField } from "@/components/forms/form-field";

export type VariantRow = {
  id: string;
  specification: string;
  sku: string | null;
  pack_size: string;
  pack_unit: string;
};

const EMPTY: VariantInput = { specification: "", sku: "", packSize: "", packUnit: "" };

/**
 * Lists a product's variants and adds or removes them. A variant is the unit that
 * quotations price, so two suppliers' quotes compare only when they name the same variant.
 */
export function VariantManager({ productId, variants }: { productId: string; variants: VariantRow[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VariantInput>({ resolver: zodResolver(variantSchema), defaultValues: EMPTY });

  const onAdd = handleSubmit(async (values) => {
    setError(null);
    const result = await createVariant(productId, values);
    if (result.ok) {
      reset(EMPTY);
      router.refresh();
    } else {
      setError(result.error);
    }
  });

  function onDelete(variantId: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteVariant(productId, variantId);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Variants</CardTitle>
        <CardDescription>
          Each variant is one specification you buy or sell, such as &quot;5 kg bag&quot;. Quotes compare only
          identical variants.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && <Alert>{error}</Alert>}

        {variants.length === 0 ? (
          <EmptyState title="No variants yet" description="Add the first specification below." />
        ) : (
          <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {variants.map((variant) => (
              <li key={variant.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {variant.specification}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {variant.pack_size} {variant.pack_unit}
                    {variant.sku ? ` · SKU ${variant.sku}` : ""}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => onDelete(variant.id)}
                  aria-label={`Remove variant ${variant.specification}`}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={onAdd} noValidate className="grid gap-4 sm:grid-cols-2" aria-label="Add a variant">
          <div className="sm:col-span-2">
            <FormField id="specification" label="Specification" error={errors.specification?.message}>
              <Input
                id="specification"
                aria-invalid={Boolean(errors.specification)}
                aria-describedby={describedBy("specification", Boolean(errors.specification))}
                disabled={isSubmitting}
                {...register("specification")}
              />
            </FormField>
          </div>
          <FormField id="packSize" label="Pack size" error={errors.packSize?.message}>
            <Input
              id="packSize"
              inputMode="decimal"
              aria-invalid={Boolean(errors.packSize)}
              disabled={isSubmitting}
              {...register("packSize")}
            />
          </FormField>
          <FormField
            id="packUnit"
            label="Pack unit"
            hint="For example kg, litre, piece."
            error={errors.packUnit?.message}
          >
            <Input
              id="packUnit"
              aria-invalid={Boolean(errors.packUnit)}
              disabled={isSubmitting}
              {...register("packUnit")}
            />
          </FormField>
          <FormField
            id="sku"
            label="SKU"
            hint="Optional. Unique for your account."
            error={errors.sku?.message}
          >
            <Input id="sku" aria-invalid={Boolean(errors.sku)} disabled={isSubmitting} {...register("sku")} />
          </FormField>
          <div className="flex items-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Adding..." : "Add variant"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
