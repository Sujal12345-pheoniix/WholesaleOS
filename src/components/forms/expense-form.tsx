"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { todayIso } from "@/lib/dates";
import { createExpense } from "@/lib/expenses/actions";
import { expenseSchema, type ExpenseInput } from "@/lib/validation/commerce";
import { FormField } from "./form-field";

export const EXPENSE_CATEGORIES = [
  "Transport",
  "Labour",
  "Rent",
  "Electricity",
  "Packaging",
  "Mandi fee",
  "Phone and internet",
  "Bank charges",
  "Other",
];

export function ExpenseForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseInput>({
    resolver: zodResolver(expenseSchema),
    defaultValues: { expenseDate: todayIso(), category: "", description: "", amount: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await createExpense(values);
    if (result.ok) {
      reset({ expenseDate: values.expenseDate, category: "", description: "", amount: "" });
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
      <FormField id="expenseDate" label="Date" error={errors.expenseDate?.message}>
        <Input
          id="expenseDate"
          type="date"
          aria-invalid={Boolean(errors.expenseDate)}
          disabled={isSubmitting}
          {...register("expenseDate")}
        />
      </FormField>
      <FormField
        id="expenseCategory"
        label="Category"
        hint="Pick one or type your own."
        error={errors.category?.message}
      >
        <Input
          id="expenseCategory"
          list="expense-categories"
          aria-invalid={Boolean(errors.category)}
          disabled={isSubmitting}
          {...register("category")}
        />
        <datalist id="expense-categories">
          {EXPENSE_CATEGORIES.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
      </FormField>
      <div className="sm:col-span-2">
        <FormField id="expenseDescription" label="Description" error={errors.description?.message}>
          <Input
            id="expenseDescription"
            aria-invalid={Boolean(errors.description)}
            disabled={isSubmitting}
            {...register("description")}
          />
        </FormField>
      </div>
      <FormField id="expenseAmount" label="Amount (₹)" error={errors.amount?.message}>
        <Input
          id="expenseAmount"
          inputMode="decimal"
          aria-invalid={Boolean(errors.amount)}
          disabled={isSubmitting}
          {...register("amount")}
        />
      </FormField>
      <div className="flex items-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : "Add expense"}
        </Button>
      </div>
    </form>
  );
}
