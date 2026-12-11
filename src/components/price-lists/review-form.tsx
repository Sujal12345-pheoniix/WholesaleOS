"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/forms/form-field";
import {
  confirmDealerQuote,
  confirmOwnCatalog,
  saveLineReview,
  type ReviewRow,
} from "@/lib/documents/actions";
import type { LineView, DocumentKind } from "@/lib/documents/queries";
import type { VariantOption } from "@/lib/options";
import { todayIso } from "@/lib/dates";

type RowState = {
  chosenVariantId: string;
  included: boolean;
  unitPrice: string;
  moq: string;
  gstRate: string;
};

export function LineReviewForm({
  documentId,
  kind,
  lines,
  variants,
  readOnly,
}: {
  documentId: string;
  kind: DocumentKind;
  lines: LineView[];
  variants: VariantOption[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    Object.fromEntries(
      lines.map((line) => [
        line.id,
        {
          // Start from the saved choice, else the suggestion. Nothing is saved until the user acts.
          chosenVariantId: line.chosenVariantId ?? line.suggestedVariantId ?? "",
          included: line.included,
          unitPrice: line.unitPrice ?? "",
          moq: line.moq ?? "",
          gstRate: line.gstRate ?? "",
        },
      ]),
    ),
  );
  const [quotedOn, setQuotedOn] = useState(todayIso());
  const [validUntil, setValidUntil] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const variantLabel = useMemo(() => new Map(variants.map((v) => [v.id, v.label])), [variants]);

  function update(id: string, patch: Partial<RowState>) {
    setRows((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  function payload(): ReviewRow[] {
    return lines.map((line) => ({
      id: line.id,
      chosenVariantId: (rows[line.id]?.chosenVariantId ?? "") as ReviewRow["chosenVariantId"],
      included: rows[line.id]?.included ?? false,
      unitPrice: rows[line.id]?.unitPrice ?? "",
      moq: rows[line.id]?.moq ?? "",
      gstRate: rows[line.id]?.gstRate ?? "",
    }));
  }

  function save(thenConfirm: boolean) {
    setMessage(null);
    startTransition(async () => {
      const saved = await saveLineReview(documentId, payload());
      if (!saved.ok) {
        setMessage({ tone: "error", text: saved.error });
        return;
      }
      if (!thenConfirm) {
        setMessage({ tone: "success", text: "Review saved. Nothing has been added yet." });
        router.refresh();
        return;
      }
      const result =
        kind === "dealer_quote"
          ? await confirmDealerQuote(documentId, { quotedOn, validUntil })
          : await confirmOwnCatalog(documentId);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      if (kind === "dealer_quote" && "quotationId" in result) {
        router.push(`/quotations/${result.quotationId}`);
      } else {
        router.refresh();
      }
    });
  }

  if (readOnly) {
    return <Alert tone="success">This list has been saved. Its lines are kept as they were read.</Alert>;
  }

  return (
    <div className="space-y-4">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full min-w-[860px] text-sm">
          <caption className="sr-only">
            Lines read from the list. Choose the product each line refers to.
          </caption>
          <thead className="bg-zinc-50 text-left text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                Include
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                As written
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Product in your shop
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Price per unit (₹)
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                GST %
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Min. order
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {lines.map((line) => {
              const row = rows[line.id];
              const suggestedLabel = line.suggestedVariantId
                ? variantLabel.get(line.suggestedVariantId)
                : null;
              return (
                <tr key={line.id} className="align-top">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Include line ${line.lineNo}`}
                      checked={row?.included ?? false}
                      onChange={(event) => update(line.id, { included: event.target.checked })}
                      disabled={pending}
                      className="mt-2 h-4 w-4"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">{line.description}</p>
                    <p className="text-zinc-500">
                      {[line.specification, line.packUnit].filter(Boolean).join(" · ") || "—"}
                    </p>
                    {line.notes && <p className="text-xs text-zinc-500">{line.notes}</p>}
                  </td>
                  <td className="px-3 py-2">
                    <Select
                      aria-label={`Product for line ${line.lineNo}`}
                      value={row?.chosenVariantId ?? ""}
                      onChange={(event) => update(line.id, { chosenVariantId: event.target.value })}
                      disabled={pending}
                    >
                      <option value="">Not in my shop yet</option>
                      {variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {variant.label}
                        </option>
                      ))}
                    </Select>
                    {suggestedLabel && line.suggestionScore !== null && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Suggested: {suggestedLabel} ({Math.round(line.suggestionScore * 100)}% match). Check
                        before saving.
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      aria-label={`Price for line ${line.lineNo}`}
                      inputMode="decimal"
                      value={row?.unitPrice ?? ""}
                      onChange={(event) => update(line.id, { unitPrice: event.target.value })}
                      disabled={pending}
                      className="w-28"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      aria-label={`GST for line ${line.lineNo}`}
                      inputMode="decimal"
                      value={row?.gstRate ?? ""}
                      onChange={(event) => update(line.id, { gstRate: event.target.value })}
                      disabled={pending}
                      className="w-20"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      aria-label={`Minimum order for line ${line.lineNo}`}
                      inputMode="decimal"
                      value={row?.moq ?? ""}
                      onChange={(event) => update(line.id, { moq: event.target.value })}
                      disabled={pending}
                      className="w-24"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {kind === "dealer_quote" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="confirmQuotedOn" label="Date the dealer quoted">
            <Input
              id="confirmQuotedOn"
              type="date"
              value={quotedOn}
              onChange={(e) => setQuotedOn(e.target.value)}
              disabled={pending}
            />
          </FormField>
          <FormField id="confirmValidUntil" label="Valid until (optional)">
            <Input
              id="confirmValidUntil"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              disabled={pending}
            />
          </FormField>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={pending} onClick={() => save(false)}>
          Save review
        </Button>
        <Button type="button" disabled={pending} onClick={() => save(true)}>
          {kind === "dealer_quote" ? "Save and add to comparisons" : "Add the new products to my shop"}
        </Button>
      </div>
      <p className="text-sm text-zinc-500">
        {kind === "dealer_quote"
          ? "Only included lines with a product and a price are added. Prices are saved as a received quotation and are never overwritten later."
          : "Lines set to “Not in my shop yet” become new products, each with one variant. Lines already linked are left alone."}
      </p>
    </div>
  );
}
