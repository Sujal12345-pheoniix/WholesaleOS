import { z } from "zod";

/**
 * Public Supabase settings. Only NEXT_PUBLIC_* values are allowed here, because
 * anything in this schema can reach the browser. Server secrets must never be added to it.
 *
 * Supabase calls the anon key the "publishable key" in newer projects. Both names are accepted.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url("NEXT_PUBLIC_SUPABASE_URL must be a full URL."),
  key: z.string().min(1, "Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)."),
});

export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

/**
 * Validates the public settings. Returns null when they are absent or malformed,
 * so the app can show a setup message instead of crashing during build or first run.
 */
export function parseSupabaseConfig(env: Record<string, string | undefined>): SupabaseConfig | null {
  const key =
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    undefined;
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined,
    key,
  });
  if (!result.success) return null;
  return {
    url: result.data.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: result.data.key,
  };
}

/** Reads the public Supabase settings from the current environment. */
export function getSupabaseConfig(): SupabaseConfig | null {
  return parseSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}
