import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { RetryButton } from "@/components/price-lists/retry-button";
import { LineReviewForm } from "@/components/price-lists/review-form";
import { getSourceDocument } from "@/lib/documents/queries";

export default async function PriceListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getSourceDocument(id);
  if (!doc) notFound();

  const isSaved = doc.status === "reviewed";
  const kindLabel = doc.kind === "own_catalog" ? "My product list" : `Dealer: ${doc.supplierName ?? "—"}`;

  return (
    <>
      <PageHeader
        title={doc.fileName}
        description={kindLabel}
        actions={
          <>
            {doc.fileUrl && (
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-zinc-700 underline-offset-4 hover:underline dark:text-zinc-300"
              >
                Open the original file
              </a>
            )}
            {doc.quotationId && (
              <Link
                href={`/quotations/${doc.quotationId}`}
                className="text-sm font-medium underline-offset-4 hover:underline"
              >
                View the quotation
              </Link>
            )}
          </>
        }
      />

      <div className="mb-4 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
        Status: <Badge variant="neutral">{doc.status}</Badge>
      </div>

      {doc.status === "failed" && (
        <div className="mb-4 space-y-3">
          <Alert>{doc.errorMessage ?? "This list could not be read."}</Alert>
          <RetryButton documentId={doc.id} />
        </div>
      )}
      {doc.status === "extracting" && <Alert tone="warning">Reading the list. Refresh in a moment.</Alert>}

      {doc.lines.length > 0 && (
        <LineReviewForm
          documentId={doc.id}
          kind={doc.kind}
          lines={doc.lines}
          variants={doc.variants}
          readOnly={isSaved}
        />
      )}
    </>
  );
}
