import { ProfileForm } from "@/components/forms/profile-form";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { getOwnProfile } from "@/lib/profile/service";
import { requireUser } from "@/lib/auth/session";

export default async function SettingsPage() {
  const user = await requireUser();

  let profile;
  try {
    profile = await getOwnProfile();
  } catch {
    return (
      <>
        <PageHeader title="Settings" description="Your account and profile." />
        <ErrorState message="We could not load your profile. Refresh the page to try again." />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Settings" description="Your account and profile." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Shown in the app. Your sign-in email cannot be changed here.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm initialFullName={profile?.full_name ?? ""} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Your sign-in details.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[8rem_1fr] gap-y-3 text-sm">
              <dt className="text-zinc-500 dark:text-zinc-400">Email</dt>
              <dd className="break-all text-zinc-900 dark:text-zinc-100">{user.email}</dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Role</dt>
              <dd className="text-zinc-900 dark:text-zinc-100">{profile?.role ?? "owner"}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
