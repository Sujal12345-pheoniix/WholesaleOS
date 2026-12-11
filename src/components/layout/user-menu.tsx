import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

type UserMenuProps = {
  email: string;
};

/** Signed-in email and a sign-out form. signOut is a Server Action, so no client state is needed. */
export function UserMenu({ email }: UserMenuProps) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="hidden max-w-[14rem] truncate text-sm text-zinc-600 md:block dark:text-zinc-400"
        title={email}
      >
        {email}
      </span>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="sm" aria-label="Sign out">
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </form>
    </div>
  );
}
