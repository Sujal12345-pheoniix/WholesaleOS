"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addQuotationAttachment } from "@/lib/quotations/actions";
import { FormField } from "@/components/forms/form-field";

/** Uploads a photo or PDF of the supplier's sheet. Files are private; links expire after five minutes. */
export function AttachmentUpload({ quotationId }: { quotationId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await addQuotationAttachment(quotationId, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <FormField
        id="attachmentFile"
        label="Attach a photo or PDF"
        hint="PDF, JPEG, PNG or WebP, up to 10 MB."
      >
        <Input
          ref={inputRef}
          id="attachmentFile"
          name="file"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          disabled={pending}
          className="h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-1 file:text-sm dark:file:bg-zinc-800"
        />
      </FormField>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Uploading..." : "Upload"}
      </Button>
    </form>
  );
}
