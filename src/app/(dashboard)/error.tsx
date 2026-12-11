"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState message="This page could not be loaded. Try again, or refresh the browser." onRetry={reset} />
  );
}
