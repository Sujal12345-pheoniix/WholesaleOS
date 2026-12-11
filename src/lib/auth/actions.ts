"use server";

import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";
import { loginSchema, profileSchema, type LoginInput, type ProfileInput } from "@/lib/validation/auth";
import type { ActionResult } from "@/lib/types";

/**
 * Signs in an existing user. Self-registration is intentionally absent: the app is
 * single-user, and accounts are created by the owner in the Supabase dashboard.
 */
export async function signIn(input: LoginInput, next: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Same message for unknown email and wrong password, so accounts cannot be enumerated.
    return { ok: false, error: "Email or password is incorrect." };
  }

  redirect(safeNextPath(next));
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Updates the signed-in user's own profile. RLS and a WITH CHECK policy enforce ownership. */
export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the name and try again." };
  }

  const { updateOwnFullName } = await import("@/lib/profile/service");
  return updateOwnFullName(parsed.data.fullName);
}
