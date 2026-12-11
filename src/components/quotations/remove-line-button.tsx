"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { removeQuotationItem } from "@/lib/quotations/actions";

export function RemoveQuotationLineButton({ quotationId, itemId }: { quotationId: string; itemId: string }) {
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
            const result = await removeQuotationItem(quotationId, itemId);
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
