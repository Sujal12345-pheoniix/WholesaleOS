"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { deleteMarketVisit, deleteObservation } from "@/lib/market-visits/actions";

export function DeleteObservationButton({
  visitId,
  observationId,
}: {
  visitId: string;
  observationId: string;
}) {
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
            const result = await deleteObservation(visitId, observationId);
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

export function DeleteVisitButton({ visitId }: { visitId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      {error && <Alert>{error}</Alert>}
      <Button
        variant="destructive"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Delete this visit and every observation in it?")) return;
          startTransition(async () => {
            const result = await deleteMarketVisit(visitId);
            if (result.ok) router.push("/market-visits");
            else setError(result.error);
          });
        }}
      >
        Delete visit
      </Button>
    </div>
  );
}
