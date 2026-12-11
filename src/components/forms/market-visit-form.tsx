"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createMarketVisit } from "@/lib/market-visits/actions";
import { marketVisitSchema, type MarketVisitInput } from "@/lib/validation/commerce";
import { describedBy, FormField } from "./form-field";

export function MarketVisitForm({ initial }: { initial: MarketVisitInput }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MarketVisitInput>({ resolver: zodResolver(marketVisitSchema), defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await createMarketVisit(values);
    if (result.ok) router.push(`/market-visits/${result.id}`);
    else setError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      <FormField id="visitDate" label="Visit date" error={errors.visitDate?.message}>
        <Input
          id="visitDate"
          type="date"
          aria-invalid={Boolean(errors.visitDate)}
          disabled={isSubmitting}
          {...register("visitDate")}
        />
      </FormField>
      <FormField
        id="marketArea"
        label="Market"
        hint="For example Sadar Bazaar or Karol Bagh."
        error={errors.marketArea?.message}
      >
        <Input
          id="marketArea"
          aria-invalid={Boolean(errors.marketArea)}
          aria-describedby={describedBy("marketArea", Boolean(errors.marketArea))}
          disabled={isSubmitting}
          {...register("marketArea")}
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
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : "Start visit"}
        </Button>
      </div>
    </form>
  );
}
