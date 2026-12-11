import { describe, expect, it } from "vitest";
import { loginSchema, profileSchema } from "@/lib/validation/auth";
import { parseSupabaseConfig } from "@/lib/supabase/config";

describe("login schema", () => {
  it("accepts a valid email and password", () => {
    expect(loginSchema.safeParse({ email: "owner@example.test", password: "x" }).success).toBe(true);
  });

  it("rejects a malformed email and an empty password", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.test", password: "" }).success).toBe(false);
  });
});

describe("profile schema", () => {
  it("trims the name and rejects blank input", () => {
    expect(profileSchema.parse({ fullName: "  Sujal  " }).fullName).toBe("Sujal");
    expect(profileSchema.safeParse({ fullName: "   " }).success).toBe(false);
  });
});

describe("public Supabase config", () => {
  it("returns the config for a valid URL and key", () => {
    expect(
      parseSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      }),
    ).toEqual({ url: "https://abc.supabase.co", anonKey: "anon" });
  });

  it("accepts the publishable key name and the legacy anon name", () => {
    expect(
      parseSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://a.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      })?.anonKey,
    ).toBe("sb_publishable_x");
    expect(
      parseSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://a.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy",
      })?.anonKey,
    ).toBe("legacy");
  });

  it("returns null for missing, blank or malformed values", () => {
    expect(parseSupabaseConfig({})).toBeNull();
    expect(
      parseSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "x", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" }),
    ).toBeNull();
    expect(
      parseSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://a.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: " " }),
    ).toBeNull();
  });
});
