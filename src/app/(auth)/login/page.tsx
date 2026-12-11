import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirect";
import { getSupabaseConfig } from "@/lib/supabase/config";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const NOTICES: Record<string, string> = {
  session: "Your session has ended. Sign in again to continue.",
  signed_out: "You have been signed out.",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(first(params.next) ?? null);

  if (await getCurrentUser()) redirect(next);

  const notice = NOTICES[first(params.error) ?? ""] ?? NOTICES[first(params.notice) ?? ""];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <p className="text-sm font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">WholesaleOS</p>
          <CardTitle className="text-xl">Sign in</CardTitle>
          <CardDescription>Access your procurement and inventory workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm next={next} notice={notice} configured={getSupabaseConfig() !== null} />
        </CardContent>
      </Card>
    </main>
  );
}
