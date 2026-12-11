"use client";

import { Button } from "./button";

type ErrorStateProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
};

/** Shown when a section fails to load. The retry button is only rendered when a handler is given. */
export function ErrorState({ title = "Something went wrong", message, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center dark:border-red-900 dark:bg-red-950"
    >
      <h3 className="text-base font-semibold text-red-900 dark:text-red-100">{title}</h3>
      <p className="max-w-md text-sm text-red-800 dark:text-red-200">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
