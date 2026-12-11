"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { userMessageForDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { nullIfBlank } from "@/lib/validation/catalog";
import {
  firstIssueMessage,
  marketVisitSchema,
  observationSchema,
  type MarketVisitInput,
  type ObservationInput,
} from "@/lib/validation/commerce";

const idSchema = z.uuid();

export async function createMarketVisit(input: MarketVisitInput): Promise<ActionResult<{ id: string }>> {
  const parsed = marketVisitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_visits")
    .insert({
      owner_id: user.id,
      visit_date: parsed.data.visitDate,
      market_area: parsed.data.marketArea.trim(),
      notes: nullIfBlank(parsed.data.notes),
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath("/market-visits");
  return { ok: true, id: data.id };
}

export async function deleteMarketVisit(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Visit not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_visits")
    .delete()
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Visit not found." };

  revalidatePath("/market-visits");
  return { ok: true };
}

export async function addObservation(visitId: string, input: ObservationInput): Promise<ActionResult> {
  if (!idSchema.safeParse(visitId).success) return { ok: false, error: "Visit not found." };
  const parsed = observationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssueMessage(parsed.error) };

  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("market_visit_observations").insert({
    owner_id: user.id,
    market_visit_id: visitId,
    observed_item: parsed.data.observedItem.trim(),
    product_variant_id: nullIfBlank(parsed.data.productVariantId),
    supplier_id: nullIfBlank(parsed.data.supplierId),
    observed_price: parsed.data.observedPrice,
    quality_rating: parsed.data.qualityRating ? Number(parsed.data.qualityRating) : null,
    notes: nullIfBlank(parsed.data.notes),
  });
  if (error) return { ok: false, error: userMessageForDbError(error) };

  revalidatePath(`/market-visits/${visitId}`);
  return { ok: true };
}

export async function deleteObservation(visitId: string, observationId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(observationId).success) return { ok: false, error: "Observation not found." };

  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_visit_observations")
    .delete()
    .eq("id", observationId)
    .eq("owner_id", user.id)
    .select("id");
  if (error) return { ok: false, error: userMessageForDbError(error) };
  if (!data || data.length === 0) return { ok: false, error: "Observation not found." };

  revalidatePath(`/market-visits/${visitId}`);
  return { ok: true };
}
