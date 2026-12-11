import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Returns the signed-in user or null. Cached per request, so layouts and pages
 * can call it without extra round trips.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  // Without configuration there is no session; requireUser sends the visitor to /login.
  if (!getSupabaseConfig()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/** Use in protected layouts and pages. Redirects to /login when signed out. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=session");
  return user;
}
