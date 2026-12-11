"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createCustomer, updateCustomer } from "@/lib/customers/actions";
import { customerSchema, type CustomerInput } from "@/lib/validation/commerce";
import { describedBy, FormField } from "./form-field";

export function CustomerForm({ customerId, initial }: { customerId?: string; initial: CustomerInput }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({ resolver: zodResolver(customerSchema), defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    setSaved(false);
    if (customerId) {
      const result = await updateCustomer(customerId, values);
      if (result.ok) {
        setSaved(true);
        router.refresh();
      } else {
        setError(result.error);
      }
      return;
    }
    const result = await createCustomer(values);
    if (result.ok) router.push(`/customers/${result.id}`);
    else setError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {error && (
        <div className="sm:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      {saved && (
        <div className="sm:col-span-2">
          <Alert tone="success">Customer saved.</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <FormField id="name" label="Customer name" error={errors.name?.message}>
          <Input
            id="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy("name", Boolean(errors.name))}
            disabled={isSubmitting}
            {...register("name")}
          />
        </FormField>
      </div>
      <FormField id="phone" label="Phone" error={errors.phone?.message}>
        <Input
          id="phone"
          inputMode="tel"
          aria-invalid={Boolean(errors.phone)}
          disabled={isSubmitting}
          {...register("phone")}
        />
      </FormField>
      <FormField
        id="gstin"
        label="GSTIN"
        hint="Only for registered buyers. Optional."
        error={errors.gstin?.message}
      >
        <Input
          id="gstin"
          autoCapitalize="characters"
          aria-invalid={Boolean(errors.gstin)}
          disabled={isSubmitting}
          {...register("gstin")}
        />
      </FormField>
      <div className="sm:col-span-2">
        <FormField id="address" label="Address" error={errors.address?.message}>
          <Input
            id="address"
            aria-invalid={Boolean(errors.address)}
            disabled={isSubmitting}
            {...register("address")}
          />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <FormField id="notes" label="Notes" error={errors.notes?.message}>
          <Textarea id="notes" disabled={isSubmitting} {...register("notes")} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : customerId ? "Save changes" : "Create customer"}
        </Button>
      </div>
    </form>
  );
}
