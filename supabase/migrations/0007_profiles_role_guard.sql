-- 0007_profiles_role_guard
-- Fixes the profile update policy from 0001.
--
-- 0001's WITH CHECK queried public.profiles inside the policy on public.profiles, which makes
-- Postgres re-apply the same policy recursively ("infinite recursion detected in policy").
-- This migration replaces the policy. The current role is read through a SECURITY DEFINER
-- function, which bypasses RLS for that single lookup, so the policy no longer recurses.
-- Behaviour kept: users can edit only their own profile and cannot change their own role.

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

drop policy if exists "profiles_update_own" on public.profiles;

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select public.current_user_role())
  );

-- Explicit privileges (Supabase grants these by default; stating them keeps the repo self-describing).
revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;
