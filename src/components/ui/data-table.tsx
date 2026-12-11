import type { ReactNode } from "react";
import { EmptyState } from "./empty-state";
import { Skeleton } from "./skeleton";
import { cn } from "@/lib/utils";

export type Column<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  className?: string;
};

type DataTableProps<Row> = {
  columns: Column<Row>[];
  rows: Row[];
  getRowId: (row: Row) => string;
  caption: string;
  emptyTitle?: string;
  emptyDescription?: string;
  /** When true, renders skeleton rows instead of data. */
  loading?: boolean;
};

/**
 * Accessible, responsive table. On narrow screens it scrolls horizontally instead of
 * squeezing columns. Handles loading and empty states itself so pages stay small.
 */
export function DataTable<Row>({
  columns,
  rows,
  getRowId,
  caption,
  emptyTitle = "Nothing here yet",
  emptyDescription = "Records you add will appear here.",
  loading = false,
}: DataTableProps<Row>) {
  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label={`Loading ${caption}`}>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={cn("px-4 py-3 font-medium", column.className)}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {rows.map((row) => (
            <tr key={getRowId(row)} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn("px-4 py-3 text-zinc-700 dark:text-zinc-300", column.className)}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
