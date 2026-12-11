"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { retryExtraction } from "@/lib/documents/actions";

export function RetryButton({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-2">
      {error && <Alert>{error}</Alert>}
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await retryExtraction(documentId);
            if (result.ok) router.refresh();
            else setError(result.error);
          });
        }}
      >
        {pending ? "Reading again…" : "Try reading again"}
      </Button>
    </div>
  );
}
