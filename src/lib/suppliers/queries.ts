import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type SupplierListItem = {
  id: string;
  name: string;
  market_area: string | null;
  is_active: boolean;
  supplier_contacts: { id: string }[];
};

export async function listSuppliers(): Promise<SupplierListItem[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name, market_area, is_active, supplier_contacts(id)")
    .order("name", { ascending: true });
  if (error) throw new Error("Could not load suppliers. Refresh to try again.");
  return data ?? [];
}

export type SupplierDetail = {
  id: string;
  name: string;
  market_area: string | null;
  gstin: string | null;
  payment_terms: string | null;
  notes: string | null;
  is_active: boolean;
  supplier_contacts: {
    id: string;
    name: string;
    role: string | null;
    phone: string | null;
    email: string | null;
    is_primary: boolean;
    notes: string | null;
  }[];
};

/** Returns null when the supplier does not exist or belongs to someone else. */
export async function getSupplier(id: string): Promise<SupplierDetail | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select(
      "id, name, market_area, gstin, payment_terms, notes, is_active, supplier_contacts(id, name, role, phone, email, is_primary, notes)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load this supplier. Refresh to try again.");
  if (!data) return null;
  return {
    ...data,
    supplier_contacts: [...(data.supplier_contacts ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name),
    ),
  };
}
