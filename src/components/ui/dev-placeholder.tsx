import { Badge } from "./badge";
import { PageHeader } from "./page-header";

type DevPlaceholderProps = {
  title: string;
  description: string;
  /** The assignment or milestone that will build this page. */
  plannedFor: string;
};

/**
 * Honest stand-in for routes that are not implemented yet. It states what is missing
 * and renders no buttons, so nothing looks like working functionality.
 */
export function DevPlaceholder({ title, description, plannedFor }: DevPlaceholderProps) {
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={<Badge variant="warning">Development placeholder</Badge>}
      />
      <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
        <p className="font-medium text-zinc-900 dark:text-zinc-100">Not implemented yet.</p>
        <p className="mt-1">
          Planned for: {plannedFor}. This page shows no data and offers no actions until then.
        </p>
      </div>
    </>
  );
}
