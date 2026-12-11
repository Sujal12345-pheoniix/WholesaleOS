import "server-only";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: "owner" | "manager" | "staff";
};

/**
 * Loads the signed-in user's profile. Returns null when signed out or when the
 * profile row is missing (the sign-up trigger normally creates it).
 */
export async function getOwnProfile(): Promise<Profile | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error("Could not load your profile.");
  return data;
}

/**
 * Updates only full_name on the caller's own profile. The query is scoped to the
 * current user's id, and RLS (plus a WITH CHECK that blocks role changes) enforces it again.
 */
export async function updateOwnFullName(fullName: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", user.id)
    .select("id");

  if (error) return { ok: false, error: "Could not save your name. Try again." };
  if (!data || data.length === 0) return { ok: false, error: "Profile not found." };
  return { ok: true };
}
