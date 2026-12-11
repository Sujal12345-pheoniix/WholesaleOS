"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { todayIso } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { recordPayment } from "@/lib/payments/actions";
import { PAYMENT_METHODS, paymentSchema, type PaymentInput } from "@/lib/validation/commerce";
import { FormField } from "./form-field";

const METHOD_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  upi: "UPI",
  cheque: "Cheque",
  other: "Other",
};

/** Records money in (from a customer) or out (to a supplier). The database refuses more than is owed. */
export function PaymentForm({
  kind,
  recordId,
  outstanding,
  submitLabel,
}: {
  kind: "sale" | "purchase";
  recordId: string;
  outstanding: string;
  submitLabel: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const today = todayIso();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PaymentInput>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: "", paidOn: today, method: "upi", reference: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await recordPayment({ kind, id: recordId }, values);
    if (result.ok) {
      reset({ amount: "", paidOn: today, method: values.method, reference: "" });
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
      <FormField
        id={`${kind}-amount`}
        label="Amount (₹)"
        hint={`Outstanding: ${outstanding}`}
        error={errors.amount?.message}
      >
        <Input
          id={`${kind}-amount`}
          inputMode="decimal"
          aria-invalid={Boolean(errors.amount)}
          disabled={isSubmitting}
          {...register("amount")}
        />
      </FormField>
      <FormField id={`${kind}-paidOn`} label="Date" error={errors.paidOn?.message}>
        <Input
          id={`${kind}-paidOn`}
          type="date"
          aria-invalid={Boolean(errors.paidOn)}
          disabled={isSubmitting}
          {...register("paidOn")}
        />
      </FormField>
      <FormField id={`${kind}-method`} label="How" error={errors.method?.message}>
        <Select id={`${kind}-method`} disabled={isSubmitting} {...register("method")}>
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {METHOD_LABELS[method]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        id={`${kind}-reference`}
        label="Reference (optional)"
        hint="UTR, cheque number or receipt."
        error={errors.reference?.message}
      >
        <Input id={`${kind}-reference`} disabled={isSubmitting} {...register("reference")} />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Recording..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
