"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { todayIso } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { receiveGoods } from "@/lib/purchasing/actions";
import { receiptSchema, type ReceiptInput } from "@/lib/validation/commerce";

export type ReceiveLine = { purchaseOrderItemId: string; label: string; remaining: string };

/**
 * Records goods arriving. Stock changes only when this is saved, at the agreed price.
 * Leave a line empty when nothing arrived for it.
 */
export function ReceiveGoodsForm({ orderId, lines }: { orderId: string; lines: ReceiveLine[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const today = todayIso();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReceiptInput>({
    resolver: zodResolver(receiptSchema),
    defaultValues: {
      receivedOn: today,
      notes: "",
      lines: lines.map((line) => ({ purchaseOrderItemId: line.purchaseOrderItemId, quantity: "" })),
    },
  });
  const { fields } = useFieldArray({ control, name: "lines" });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const result = await receiveGoods(orderId, values);
    if (result.ok) {
      reset({ ...values, notes: "", lines: values.lines.map((line) => ({ ...line, quantity: "" })) });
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
      <FormField id="receivedOn" label="Received on" error={errors.receivedOn?.message}>
        <Input
          id="receivedOn"
          type="date"
          aria-invalid={Boolean(errors.receivedOn)}
          disabled={isSubmitting}
          {...register("receivedOn")}
        />
      </FormField>
      <FormField id="receiveNotes" label="Delivery note (optional)" error={errors.notes?.message}>
        <Textarea id="receiveNotes" disabled={isSubmitting} {...register("notes")} />
      </FormField>
      {fields.map((field, index) => {
        const line = lines[index];
        if (!line) return null;
        return (
          <div key={field.id} className="sm:col-span-2">
            <input type="hidden" {...register(`lines.${index}.purchaseOrderItemId`)} />
            <FormField
              id={`receive-${index}`}
              label={line.label}
              hint={`${line.remaining} still to arrive`}
              error={errors.lines?.[index]?.quantity?.message}
            >
              <Input
                id={`receive-${index}`}
                inputMode="decimal"
                placeholder="0"
                aria-invalid={Boolean(errors.lines?.[index])}
                disabled={isSubmitting}
                {...register(`lines.${index}.quantity`)}
              />
            </FormField>
          </div>
        );
      })}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving receipt..." : "Record goods received"}
        </Button>
      </div>
    </form>
  );
}
