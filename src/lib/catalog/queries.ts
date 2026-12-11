import "server-only";

import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export type ProductListItem = {
  id: string;
  name: string;
  brand: string | null;
  unit_of_measure: string;
  is_active: boolean;
  product_variants: { id: string }[];
};

export async function listProducts(): Promise<ProductListItem[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, brand, unit_of_measure, is_active, product_variants(id)")
    .order("name", { ascending: true });
  if (error) throw new Error("Could not load products. Refresh to try again.");
  return data ?? [];
}

export type ProductDetail = {
  id: string;
  name: string;
  brand: string | null;
  hsn_code: string | null;
  gst_rate: string | null;
  unit_of_measure: string;
  description: string | null;
  is_active: boolean;
  category: { name: string } | null;
  product_variants: {
    id: string;
    specification: string;
    sku: string | null;
    pack_size: string;
    pack_unit: string;
  }[];
};

/** Returns null when the product does not exist or belongs to someone else (RLS hides it). */
export async function getProduct(id: string): Promise<ProductDetail | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, name, brand, hsn_code, gst_rate, unit_of_measure, description, is_active, category:categories(name), product_variants(id, specification, sku, pack_size, pack_unit)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load this product. Refresh to try again.");
  if (!data) return null;
  return {
    ...data,
    category: Array.isArray(data.category) ? (data.category[0] ?? null) : data.category,
    product_variants: [...(data.product_variants ?? [])].sort((a, b) =>
      a.specification.localeCompare(b.specification),
    ),
  };
}
