# Development

## Prerequisites

- Node.js 22 LTS recommended. Node 20.9+ works, but Supabase has announced it is dropping Node 20.
- npm 10+.
- Optional, for a local database: Docker Desktop and the Supabase CLI (`npx supabase` works without a global install).

## First-time setup

```powershell
npm install
Copy-Item .env.example .env.local
```

Edit `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Then:

```powershell
npm run dev
```

Open http://localhost:3000. You will be sent to `/login`.

### Creating the owner account

Self-registration is disabled. In the Supabase dashboard, go to Authentication > Users > Add user,
enter the email and a strong password, and tick auto-confirm. The sign-up trigger creates the profile.

### Environment files

| File           | Committed | Purpose                                                                    |
| -------------- | --------- | -------------------------------------------------------------------------- |
| `.env.example` | Yes       | Variable names and comments only                                           |
| `.env.local`   | No        | Your real values for development and local production builds               |
| `.env`         | No        | Also loaded by Next.js. Put values in `.env.local` unless you know why not |

Only `NEXT_PUBLIC_*` values reach the browser. Never add a service-role key anywhere in the project.

## Commands

| Command              | When to run it                                                          |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run dev`        | While building                                                          |
| `npm run check`      | Before committing. Runs format, lint, types, tests and migration checks |
| `npm test`           | After changing logic or the schema                                      |
| `npm run test:watch` | While writing tests                                                     |
| `npm run build`      | Before merging a milestone                                              |
| `npm run db:check`   | After adding or renaming a migration                                    |

## Working with the database locally

```powershell
npm run db:start          # needs Docker; starts Postgres, Auth and Studio on localhost
npm run db:new -- add_products
npm run db:reset          # rebuilds local DB from migrations and seed.sql
```

Local Studio runs at http://localhost:54323. Set `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
and copy the local anon key from `npx supabase status` to test against the local stack.

## Tests

- `tests/unit/`: money, pricing, validation, navigation, route guard, sign-in action, redirect safety, secrets guard.
- `tests/db/`: migrations apply, RLS and ownership, quotation history locks, audit trail, storage privacy.
- `tests/sidebar-nav.test.tsx`: component test (jsdom).

A failing ownership or price-history test is a security or data-integrity bug. Fix the code or the
schema. Do not relax the assertion.

## Adding a module

1. Add the migration (`npm run db:new`), with `owner_id`, composite FKs, constraints, RLS, and an
   audit trigger for business data.
2. Add the database tests for ownership and any business rule.
3. Put business rules in `src/lib/<module>/`, with unit tests.
4. Add Zod schemas in `src/lib/validation/`.
5. Add a Server Action in `src/lib/<module>/actions.ts` (or in the route folder), validating input again on the server.
6. Replace the page's `DevPlaceholder` with the real page. Use `DataTable`, `EmptyState`, `ErrorState` and `Skeleton`.
7. Update the navigation only if the route changes.
8. Update DATABASE.md.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for environments, migrations, backups and the release checklist.

## Deployment preparation (historical checklist)

Not deployed yet. Before the first deploy:

1. Create a separate Supabase project for production. Never reuse the development project.
   In its Authentication settings, turn off "Allow new users to sign up". The local `config.toml` setting does not apply to hosted projects.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the host's environment settings.
3. Add the production domain and `http://localhost:3000` (for local work) under Authentication > URL configuration, including `/auth/callback`.
4. Apply migrations to the production project with `npm run db:push`. Check `npx supabase migration list` first.
5. Create the owner user in the production dashboard.
6. Run `npm run check` and `npm run build` on the commit being deployed.

Nothing is deployed, and no hosting account has been created.

## Troubleshooting

| Symptom                              | Cause and fix                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Redirect loop to `/login`            | Cookies blocked, or the URL config does not match. Check the dev URL is `localhost`, not `127.0.0.1`, unless configured |
| "Supabase is not configured"         | `.env.local` is empty or not saved. Restart `npm run dev` after editing                                                 |
| Sign-in fails for a correct password | The user is not auto-confirmed. Confirm in the dashboard                                                                |
| Empty lists after sign-in            | RLS shows only rows whose `owner_id` is you. Create data as the signed-in user                                          |
| `db:check` fails                     | A migration was renamed or inserted out of order. Restore the original name                                             |

## Applying migrations to a hosted project (what was done for the first apply)

- Dry run first: `npx supabase db push --dry-run --db-url "<url>"`.
- The direct host (`db.<ref>.supabase.co`) can be IPv6-only. If it does not resolve, use the
  session pooler for the project's region instead (`aws-0-<region>.pooler.supabase.com`, user `postgres.<ref>`).
- Apply with `--yes` only after reviewing the dry run. The CLI asks for explicit consent otherwise.
- Keep the database URL out of git. `.env` and `.env.local` are both ignored; prefer `.env.local`.
- The first apply went to the `ap-northeast-2` pooler and recorded migrations 0001 to 0007 in
  `supabase_migrations`. `migration list` then shows every file as applied.
