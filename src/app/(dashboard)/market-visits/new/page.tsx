import { PageHeader } from "@/components/ui/page-header";
import { MarketVisitForm } from "@/components/forms/market-visit-form";
import { todayIso } from "@/lib/dates";

export default function NewMarketVisitPage() {
  return (
    <>
      <PageHeader
        title="New market visit"
        description="Record the market and date, then add the prices you see."
      />
      <MarketVisitForm initial={{ visitDate: todayIso(), marketArea: "", notes: "" }} />
    </>
  );
}
