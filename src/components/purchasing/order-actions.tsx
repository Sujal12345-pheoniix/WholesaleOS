"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  cancelPurchaseOrder,
  deletePurchaseOrder,
  placePurchaseOrder,
  removePurchaseLine,
} from "@/lib/purchasing/actions";

export function PurchaseOrderActions({
  orderId,
  status,
  lineCount,
}: {
  orderId: string;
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
        setError(result.error ?? "Could not update the order.");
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
            <Button
              disabled={pending || lineCount === 0}
              onClick={() => run(() => placePurchaseOrder(orderId))}
            >
              Place order
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Delete this draft order and its lines?")) return;
                run(
                  () => deletePurchaseOrder(orderId),
                  () => router.push("/purchases"),
                );
              }}
            >
              Delete draft
            </Button>
          </>
        )}
        {(status === "draft" || status === "placed") && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => run(() => cancelPurchaseOrder(orderId))}
          >
            Cancel order
          </Button>
        )}
      </div>
      {status === "draft" && lineCount === 0 && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Add at least one line before placing the order.
        </p>
      )}
    </div>
  );
}

export function RemovePurchaseLineButton({ orderId, lineId }: { orderId: string; lineId: string }) {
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
            const result = await removePurchaseLine(orderId, lineId);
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
