"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { describedBy, FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { todayIso } from "@/lib/dates";
import {
  addSaleLine,
  cancelSale,
  confirmSale,
  createSaleOrder,
  deleteSaleOrder,
  recordSalesReturn,
  removeSaleLine,
} from "@/lib/sales/actions";
import {
  saleLineSchema,
  saleOrderSchema,
  returnSchema,
  type ReturnInput,
  type SaleLineInput,
  type SaleOrderInput,
} from "@/lib/validation/commerce";

type Choice = { id: string; label: string };
type VariantChoice = Choice & { gstRate: string };

export function SaleOrderForm({ customers }: { customers: Choice[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SaleOrderInput>({
    resolver: zodResolver(saleOrderSchema),
    defaultValues: { customerId: "", saleDate: todayIso(), notes: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await createSaleOrder(values);
    if (result.ok) router.push(`/sales/${result.id}`);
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
        <FormField id="customerId" label="Customer" error={errors.customerId?.message}>
          <Select
            id="customerId"
            aria-invalid={Boolean(errors.customerId)}
            aria-describedby={describedBy("customerId", Boolean(errors.customerId))}
            disabled={isSubmitting}
            {...register("customerId")}
          >
            <option value="">Choose a customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.label}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      <FormField id="saleDate" label="Sale date" error={errors.saleDate?.message}>
        <Input
          id="saleDate"
          type="date"
          aria-invalid={Boolean(errors.saleDate)}
          disabled={isSubmitting}
          {...register("saleDate")}
        />
      </FormField>
      <div className="sm:col-span-2">
        <FormField id="saleNotes" label="Notes" error={errors.notes?.message}>
          <Textarea id="saleNotes" disabled={isSubmitting} {...register("notes")} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating..." : "Create draft sale"}
        </Button>
      </div>
    </form>
  );
}

export function SaleLineForm({ saleId, variants }: { saleId: string; variants: VariantChoice[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SaleLineInput>({
    resolver: zodResolver(saleLineSchema),
    defaultValues: { productVariantId: "", quantity: "", unitPrice: "", gstRate: "0" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await addSaleLine(saleId, values);
    if (result.ok) {
      reset({ productVariantId: "", quantity: "", unitPrice: "", gstRate: "0" });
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
        <FormField id="saleProduct" label="Product" error={errors.productVariantId?.message}>
          <Select
            id="saleProduct"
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
      <FormField id="saleQty" label="Quantity" error={errors.quantity?.message}>
        <Input
          id="saleQty"
          inputMode="decimal"
          aria-invalid={Boolean(errors.quantity)}
          disabled={isSubmitting}
          {...register("quantity")}
        />
      </FormField>
      <FormField
        id="salePrice"
        label="Selling price per unit (₹)"
        hint="Before GST."
        error={errors.unitPrice?.message}
      >
        <Input
          id="salePrice"
          inputMode="decimal"
          aria-invalid={Boolean(errors.unitPrice)}
          disabled={isSubmitting}
          {...register("unitPrice")}
        />
      </FormField>
      <FormField id="saleGst" label="GST %" error={errors.gstRate?.message}>
        <Input
          id="saleGst"
          inputMode="decimal"
          aria-invalid={Boolean(errors.gstRate)}
          disabled={isSubmitting}
          {...register("gstRate")}
        />
      </FormField>
      <div className="flex items-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Adding..." : "Add line"}
        </Button>
      </div>
    </form>
  );
}

export function SaleActions({
  saleId,
  status,
  lineCount,
}: {
  saleId: string;
  status: string;
  lineCount: number;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Could not update the sale.");
        return;
      }
      after?.();
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {status === "draft" && (
          <>
            <Button disabled={pending || lineCount === 0} onClick={() => run(() => confirmSale(saleId))}>
              Confirm sale
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Delete this draft sale and its lines?")) return;
                run(
                  () => deleteSaleOrder(saleId),
                  () => router.push("/sales"),
                );
              }}
            >
              Delete draft
            </Button>
          </>
        )}
        {status === "draft" && (
          <Button variant="outline" disabled={pending} onClick={() => run(() => cancelSale(saleId))}>
            Cancel sale
          </Button>
        )}
      </div>
      {status === "draft" && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Confirming takes the goods out of stock at their average cost. Add the lines first.
        </p>
      )}
    </div>
  );
}

export function RemoveSaleLineButton({ saleId, lineId }: { saleId: string; lineId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await removeSaleLine(saleId, lineId);
            if (result.ok) router.refresh();
            else setError(result.error);
          })
        }
      >
        Remove
      </Button>
      {error && <Alert className="text-xs">{error}</Alert>}
    </div>
  );
}

export function SalesReturnForm({
  saleId,
  lines,
}: {
  saleId: string;
  lines: { salesOrderItemId: string; label: string; remaining: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const today = todayIso();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReturnInput>({
    resolver: zodResolver(returnSchema),
    defaultValues: {
      returnDate: today,
      reason: "",
      lines: lines.map((line) => ({ salesOrderItemId: line.salesOrderItemId, quantity: "" })),
    },
  });
  const { fields } = useFieldArray({ control, name: "lines" });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    setSuccess(null);
    const result = await recordSalesReturn(saleId, values);
    if (result.ok) {
      reset({
        returnDate: today,
        reason: "",
        lines: values.lines.map((line) => ({ ...line, quantity: "" })),
      });
      setSuccess("Return recorded. Stock has been added back at the original cost.");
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
      {success && (
        <div className="sm:col-span-2">
          <Alert tone="success">{success}</Alert>
        </div>
      )}
      <FormField id="returnDate" label="Return date" error={errors.returnDate?.message}>
        <Input id="returnDate" type="date" disabled={isSubmitting} {...register("returnDate")} />
      </FormField>
      <FormField id="returnReason" label="Reason" error={errors.reason?.message}>
        <Input
          id="returnReason"
          aria-invalid={Boolean(errors.reason)}
          disabled={isSubmitting}
          {...register("reason")}
        />
      </FormField>
      {fields.map((field, index) => {
        const line = lines[index];
        if (!line) return null;
        return (
          <div key={field.id} className="sm:col-span-2">
            <input type="hidden" {...register(`lines.${index}.salesOrderItemId`)} />
            <FormField
              id={`return-${index}`}
              label={line.label}
              hint={`${line.remaining} can still be returned`}
              error={errors.lines?.[index]?.quantity?.message}
            >
              <Input
                id={`return-${index}`}
                inputMode="decimal"
                placeholder="0"
                disabled={isSubmitting}
                {...register(`lines.${index}.quantity`)}
              />
            </FormField>
          </div>
        );
      })}
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={isSubmitting}>
          {isSubmitting ? "Recording..." : "Record return"}
        </Button>
      </div>
    </form>
  );
}
