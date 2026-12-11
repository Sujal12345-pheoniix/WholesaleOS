import "server-only";

import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  address: string | null;
  notes: string | null;
};

export async function listCustomers(): Promise<CustomerRow[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, gstin, address, notes")
    .order("name", { ascending: true });
  if (error) throw new Error("Could not load customers. Refresh to try again.");
  return data ?? [];
}

export async function getCustomer(id: string): Promise<CustomerRow | null> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, gstin, address, notes")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load this customer. Refresh to try again.");
  return data ?? null;
}
