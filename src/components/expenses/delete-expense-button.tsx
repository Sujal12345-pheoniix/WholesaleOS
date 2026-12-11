"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { deleteExpense } from "@/lib/expenses/actions";

export function DeleteExpenseButton({ expenseId }: { expenseId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Delete this expense? It will no longer count in your profit.")) return;
          startTransition(async () => {
            setError(null);
            const result = await deleteExpense(expenseId);
            if (result.ok) router.refresh();
            else setError(result.error);
          });
        }}
      >
        Delete
      </Button>
      {error && <Alert className="text-xs">{error}</Alert>}
    </div>
  );
}
