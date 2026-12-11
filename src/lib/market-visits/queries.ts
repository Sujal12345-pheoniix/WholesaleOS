import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type VisitListItem = {
  id: string;
  visit_date: string;
  market_area: string;
  market_visit_observations: { id: string }[];
};

export async function listMarketVisits(): Promise<VisitListItem[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_visits")
    .select("id, visit_date, market_area, market_visit_observations(id)")
    .order("visit_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load market visits. Refresh to try again.");
  return (data ?? []) as unknown as VisitListItem[];
}

export type ObservationRow = {
  id: string;
  observed_item: string;
  observed_price: string;
  quality_rating: number | null;
  notes: string | null;
  product_variant_id: string | null;
  supplier_id: string | null;
  product_variants: { specification: string; products: { name: string } | null } | null;
  suppliers: { name: string } | null;
};

export type VisitDetail = {
  id: string;
  visit_date: string;
  market_area: string;
  notes: string | null;
  market_visit_observations: ObservationRow[];
};

export async function getMarketVisit(id: string): Promise<VisitDetail | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_visits")
    .select(
      `id, visit_date, market_area, notes,
       market_visit_observations(id, observed_item, observed_price, quality_rating, notes, product_variant_id,
         supplier_id, product_variants(specification, products(name)), suppliers(name))`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "market_visit_observations", ascending: true })
    .maybeSingle();
  if (error) throw new Error("Could not load this visit. Refresh to try again.");
  return (data as unknown as VisitDetail | null) ?? null;
}
