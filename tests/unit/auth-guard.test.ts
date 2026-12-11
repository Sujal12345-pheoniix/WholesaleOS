import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getUser = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser } }),
}));

import { updateSession, isPublicPath } from "@/lib/supabase/proxy";

const CONFIGURED_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-test-key",
};

function request(path: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

function setEnv(values: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe("route guard (proxy)", () => {
  beforeEach(() => {
    getUser.mockReset();
    setEnv(CONFIGURED_ENV);
  });

  it("sends anonymous visitors from protected pages to login, keeping the destination", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const response = await updateSession(request("/quotations?tab=open"));
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/quotations?tab=open");
  });

  it("lets anonymous visitors reach the login page and auth callback", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await updateSession(request("/login"))).headers.get("location")).toBeNull();
    expect((await updateSession(request("/auth/callback?code=abc"))).headers.get("location")).toBeNull();
  });

  it("sends signed-in users away from the login page", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const response = await updateSession(request("/login"));
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/dashboard");
  });

  it("lets signed-in users through to protected pages", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect((await updateSession(request("/products"))).headers.get("location")).toBeNull();
  });

  it("fails closed to the login page when Supabase is not configured", async () => {
    setEnv({ NEXT_PUBLIC_SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined });
    const response = await updateSession(request("/dashboard"));
    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("error")).toBe("config");
    expect(getUser).not.toHaveBeenCalled();
  });
});

describe("public path matching", () => {
  it("matches the login page and auth routes only", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/loginx")).toBe(false);
    expect(isPublicPath("/products")).toBe(false);
  });
});
