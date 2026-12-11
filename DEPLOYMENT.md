# Deployment strategy

WholesaleOS is one Next.js app and one Supabase project per environment. This document states what
runs where, how changes reach production, and what must be decided before real business data goes in.

## Environments

| Environment | App runs on                               | Database                                                    | Purpose                      |
| ----------- | ----------------------------------------- | ----------------------------------------------------------- | ---------------------------- |
| Local       | `npm run dev` on your PC                  | Hosted dev project (or local stack with `npm run db:start`) | Build and check features     |
| Preview     | Hosting preview URL for each pull request | Shared **staging** project                                  | Review a change before merge |
| Production  | `main` branch, production URL             | **Production** project, separate from staging               | Real business data           |

Rules:

1. Production data never goes into staging or local development, and test data never goes into production.
2. Each environment has its own Supabase project, so its keys and users are separate.
3. Only the production project holds real supplier and business records.

## What the app needs at runtime

| Variable                               | Where it lives               | Sent to browser                |
| -------------------------------------- | ---------------------------- | ------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Hosting environment settings | Yes (public)                   |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Hosting environment settings | Yes (public, protected by RLS) |
| `CLOUDINARY_CLOUD_NAME`                | Hosting environment settings | No (server only)               |
| `CLOUDINARY_API_KEY`                   | Hosting environment settings | No (server only)               |
| `CLOUDINARY_API_SECRET`                | Hosting environment settings | No (server only, secret)       |
| `ANTHROPIC_API_KEY`                    | Hosting environment settings | No (server only, secret)       |
| `ANTHROPIC_MODEL`                      | Hosting environment settings | No (optional, has a default)   |

The Cloudinary and Anthropic values power price-list uploads and reading. Without them, those screens explain
what is missing and the rest of the app still works. The service-role key and the database URL are never set on
the hosting platform. The database URL is used only by the migration workflow, from a GitHub secret.

## Hosting platform

Recommended: **Vercel**, which is built for Next.js and has a free tier for trial and personal use.

Decision needed before real business use: Vercel's Hobby plan is for non-commercial use. A business that
sells goods should use a paid plan, or host the app elsewhere. Check current terms and prices before choosing.

Alternatives, if cost or policy rules out Vercel:

- Self-host with `npm run build` and `npm start` on a small server behind HTTPS (paid server, you run updates).
- Another Node-capable host. Next.js has adapters for most of them. Verify features such as proxy (middleware) support first.

Whichever is chosen, the app itself does not change.

## Supabase

- **Free plan limits to plan for:** projects pause after about a week of no activity, and free projects get no automatic
  daily backups. Use a paid plan for production before business data is stored, or export backups yourself (see below).
- **Auth settings per project:**
  - Site URL: the production URL (staging: the staging URL).
  - Redirect URLs: `<site>/auth/callback`, plus `http://localhost:3000/auth/callback` on development projects only.
  - "Allow new users to sign up": **off** on staging and production.
  - Create accounts manually, with auto-confirm on, or add an invitation flow later as a deliberate decision.
- **Storage:** the `supplier-invoices` bucket is created by migration 0006 and must stay private.

## Continuous integration (free)

`.github/workflows/ci.yml` runs on every pull request and every push to `main`. It needs no secrets.

1. `npm ci`
2. `npm run check`: format, lint, typecheck, 70+ tests, migration file check.
3. `npm run build`.

A failed check blocks the merge once branch protection requires it (see below).

## Database migrations

`.github/workflows/migrate.yml` is manual only. It requires typing `APPLY` and runs in a GitHub
environment called `production`. Configure that environment with required reviewers.

Setup, once per project:

1. In the Supabase dashboard, open the project, click **Connect**, and copy the **session pooler** URL. Use it
   because the direct host can be IPv6-only.
2. In GitHub, go to Settings > Environments > `production` and add the secret `SUPABASE_DB_URL`.
   Add a separate environment for staging if you use one, with its own secret.

Release order for a schema change:

1. Open a pull request that includes the new migration file. CI validates it.
2. Merge after review.
3. Run **Migrate database** for the target environment. It does a dry run, then applies the pending migrations.
4. Check the migration list (`npx supabase migration list --db-url ...`). Every file should show as applied.
5. Deploy the application code that uses the change. Schema first, then code, so the old code keeps working during the switch.

Migrations are forward-only. A mistake is fixed with a new migration, never by editing an applied one.
Destructive changes (dropping tables or columns, changing types) need a separate written plan and a backup first.

## Backups

Before every production migration, export the database. With the PostgreSQL client installed:

```powershell
pg_dump "<session pooler URL>" --schema=public --schema=auth --no-owner --file "backup-$(Get-Date -Format yyyyMMdd-HHmm).sql"
```

Store the dump somewhere private (not in git). Restore-test one dump on a scratch project before relying on the process.

## Release checklist

- [ ] CI is green on the pull request.
- [ ] Migration reviewed; RLS and ownership considered for every new table.
- [ ] Staging: migrate, deploy the preview, sign in with a staging user, exercise the change.
- [ ] Production backup taken (see above).
- [ ] Migrate production (manual workflow, `APPLY`).
- [ ] Merge to `main`; production deploys automatically from the hosting platform.
- [ ] Smoke test production: sign in, open Dashboard, Products, Suppliers. Sign out.
- [ ] Check host logs and Supabase logs for errors for 15 minutes.

## Branch protection (GitHub, free for public repos; private repos need a plan that supports it)

On `main`: require a pull request, require the `check` CI job, block force pushes and deletions.
If branch protection is not available on your plan, follow the same rules by convention and keep `main` releasable.

## Security headers

`next.config.ts` sets `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`,
`X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. Known limitation: the CSP allows
`'unsafe-inline'` for scripts and styles, which Next.js needs without nonces. Tightening that is planned work.

## Monitoring

- Hosting platform: deployment logs and runtime logs.
- Supabase: the project's logs for auth and API errors.
- Users report problems through the owner. Automated error tracking would add a paid or third-party service,
  so it is not included yet. Add it only after a decision on cost.

## Rollback

- **Application:** redeploy the previous production deployment on the hosting platform. Nothing else is needed,
  provided the schema is backward compatible (see release order).
- **Database:** restore the backup taken before the migration, or write a forward migration that undoes the change.
