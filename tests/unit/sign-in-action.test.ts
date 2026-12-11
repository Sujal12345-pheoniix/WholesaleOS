import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
const redirect = vi.fn((target: string) => {
  throw new Error(`NEXT_REDIRECT:${target}`);
});

vi.mock("next/navigation", () => ({ redirect: (target: string) => redirect(target) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword } }),
}));

import { signIn } from "@/lib/auth/actions";

describe("signIn action", () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
    redirect.mockClear();
  });

  it("rejects invalid input before contacting Supabase", async () => {
    const result = await signIn({ email: "not-an-email", password: "x" }, "/");
    expect(result).toEqual({ ok: false, error: "Enter a valid email address." });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("returns the same generic message for any credential failure", async () => {
    signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const result = await signIn({ email: "owner@example.test", password: "wrong" }, "/");
    expect(result).toEqual({ ok: false, error: "Email or password is incorrect." });
  });

  it("redirects to the requested page after success, never to an external site", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    await expect(
      signIn({ email: "owner@example.test", password: "right" }, "https://evil.example"),
    ).rejects.toThrow("NEXT_REDIRECT:/");
    await expect(signIn({ email: "owner@example.test", password: "right" }, "/products")).rejects.toThrow(
      "NEXT_REDIRECT:/products",
    );
  });
});
