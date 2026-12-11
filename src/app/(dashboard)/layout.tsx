import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/session";

// Session data is per user, so these pages are never prerendered.
export const dynamic = "force-dynamic";

/**
 * Protects every dashboard page. The proxy redirects anonymous visitors first;
 * requireUser() here is the authoritative check.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return <AppShell userEmail={user.email ?? "Signed in"}>{children}</AppShell>;
}
