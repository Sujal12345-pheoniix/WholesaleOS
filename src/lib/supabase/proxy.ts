import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

/** Paths anyone can open without signing in. */
export const PUBLIC_PATHS = ["/login", "/auth"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Refreshes the Supabase session cookies on every proxied request and applies
 * the optimistic route guard. The real authorization check still happens in
 * the dashboard layout (requireUser), as Next.js recommends for proxies.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  const { pathname, search } = request.nextUrl;

  if (!config) {
    // Without configuration nobody can sign in, so send protected pages to login
    // where a setup message is shown.
    if (!isPublicPath(pathname)) {
      return redirectTo(request, "/login", { error: "config" });
    }
    return response;
  }

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() validates the token with Supabase Auth. Do not replace it with getSession().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicPath(pathname)) {
    return redirectTo(request, "/login", {
      next: `${pathname}${search}`,
    });
  }

  if (user && pathname === "/login") {
    return redirectTo(request, "/dashboard", {});
  }

  return response;
}

function redirectTo(request: NextRequest, path: string, params: Record<string, string>) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return NextResponse.redirect(url);
}
