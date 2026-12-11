"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { deleteQuotation, setQuotationStatus } from "@/lib/quotations/actions";
import type { QuotationStatusAction } from "@/lib/validation/commerce";

const NEXT: Record<string, { status: QuotationStatusAction; label: string }[]> = {
  received: [
    { status: "accepted", label: "Mark accepted" },
    { status: "rejected", label: "Mark rejected" },
    { status: "expired", label: "Mark expired" },
  ],
};

/**
 * Moves a quotation forward. Receiving locks its prices; accepted, rejected and expired are final.
 * Only drafts can be deleted, and the database enforces that too.
 */
export function QuotationStatusActions({
  quotationId,
  status,
  itemCount,
}: {
  quotationId: string;
  status: string;
  itemCount: number;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Could not update the quotation.");
        return;
      }
      after?.();
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {status === "draft" && (
          <>
            <Button
              disabled={pending || itemCount === 0}
              title={itemCount === 0 ? "Add at least one priced line first." : undefined}
              onClick={() => run(() => setQuotationStatus(quotationId, "received"))}
            >
              Mark as received
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Delete this draft quotation? Its lines will be removed too.")) return;
                run(
                  () => deleteQuotation(quotationId),
                  () => router.push("/quotations"),
                );
              }}
            >
              Delete draft
            </Button>
          </>
        )}
        {(NEXT[status] ?? []).map((action) => (
          <Button
            key={action.status}
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setQuotationStatus(quotationId, action.status))}
          >
            {action.label}
          </Button>
        ))}
      </div>
      {status === "draft" && itemCount === 0 && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Add at least one priced line before marking the quotation received.
        </p>
      )}
    </div>
  );
}
