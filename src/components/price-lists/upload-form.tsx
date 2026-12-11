"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/forms/form-field";
import { uploadPriceList } from "@/lib/documents/actions";
import type { SelectOption } from "@/lib/options";

export function PriceListUploadForm({
  suppliers,
  defaultKind = "dealer_quote",
}: {
  suppliers: SelectOption[];
  defaultKind?: "dealer_quote" | "own_catalog";
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"dealer_quote" | "own_catalog">(defaultKind);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await uploadPriceList(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.warning) setNotice(result.warning);
      router.push(`/price-lists/${result.id}`);
    });
  }

  return (
    <form action={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
      {error && (
        <div className="sm:col-span-2">
          <Alert>{error}</Alert>
        </div>
      )}
      {notice && (
        <div className="sm:col-span-2">
          <Alert tone="warning">{notice}</Alert>
        </div>
      )}
      <FormField id="listKind" label="What is this list?">
        <Select
          id="listKind"
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value as "dealer_quote" | "own_catalog")}
          disabled={pending}
        >
          <option value="dealer_quote">A dealer&apos;s price list</option>
          <option value="own_catalog">My own product list</option>
        </Select>
      </FormField>
      {kind === "dealer_quote" && (
        <FormField id="listSupplier" label="Dealer" hint="Prices in this list are saved under this dealer.">
          <Select id="listSupplier" name="supplierId" defaultValue="" required disabled={pending}>
            <option value="" disabled>
              Choose a dealer
            </option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.label}
              </option>
            ))}
          </Select>
        </FormField>
      )}
      <div className="sm:col-span-2">
        <FormField
          id="listFile"
          label="Photo or PDF"
          hint="JPEG, PNG, WebP or PDF, up to 10 MB. Photos of printed lists work well."
        >
          <Input
            id="listFile"
            name="file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            required
            disabled={pending}
          />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Reading the list…" : "Upload and read"}
        </Button>
      </div>
    </form>
  );
}
