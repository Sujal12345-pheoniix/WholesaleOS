import { z } from "zod";

/**
 * Public Supabase settings. Only NEXT_PUBLIC_* values are allowed here, because
 * anything in this schema can reach the browser. Server secrets must never be added to it.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url("NEXT_PUBLIC_SUPABASE_URL must be a full URL."),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is empty."),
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
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || undefined,
  });
  if (!result.success) return null;
  return {
    url: result.data.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: result.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/** Reads the public Supabase settings from the current environment. */
export function getSupabaseConfig(): SupabaseConfig | null {
  return parseSupabaseConfig({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}
