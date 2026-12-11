import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type VariantOption = { id: string; label: string; gstRate: string; unit: string };
export type SelectOption = { id: string; label: string };

type ProductRef = { name: string; gst_rate: number | string | null; is_active: boolean };

/** Active product variants, for pickers. The label is what the user recognises on the shop floor. */
export async function listVariantOptions(): Promise<VariantOption[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_variants")
    .select("id, specification, pack_size, pack_unit, is_active, products(name, gst_rate, is_active)")
    .eq("is_active", true)
    .order("specification", { ascending: true });
  if (error) throw new Error("Could not load products. Refresh to try again.");

  return (data ?? []).flatMap((row) => {
    const product = row.products as unknown as ProductRef | null;
    if (!product || !product.is_active) return [];
    return [
      {
        id: row.id as string,
        label: `${product.name} · ${row.specification as string}`,
        gstRate: String(product.gst_rate ?? 0),
        unit: row.pack_unit as string,
      },
    ];
  });
}

export async function listSupplierOptions(): Promise<SelectOption[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error) throw new Error("Could not load suppliers. Refresh to try again.");
  return (data ?? []).map((row) => ({ id: row.id as string, label: row.name as string }));
}

export async function listCustomerOptions(): Promise<SelectOption[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name")
    .order("name", { ascending: true });
  if (error) throw new Error("Could not load customers. Refresh to try again.");
  return (data ?? []).map((row) => ({ id: row.id as string, label: row.name as string }));
}
