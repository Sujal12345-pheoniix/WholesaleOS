# Architecture

## Principles

From CLAUDE.md: feature-based modules, UI separated from business logic and database access,
server-side sensitive mutations, NUMERIC money with decimal-safe arithmetic, and RLS on every
business table. Nothing in this document relaxes those rules.

## Stack

| Concern       | Choice                                            | Notes                                         |
| ------------- | ------------------------------------------------- | --------------------------------------------- |
| Framework     | Next.js 16 App Router, Turbopack                  | Proxy (not middleware) for the session guard  |
| Language      | TypeScript, `strict`                              | Target ES2020 for BigInt money arithmetic     |
| Styling       | Tailwind CSS v4                                   |                                               |
| Components    | shadcn/ui-style primitives in `src/components/ui` | Hand-written to the shadcn API, see decisions |
| Icons         | lucide-react                                      |                                               |
| Validation    | Zod v4                                            | Shared by forms and Server Actions            |
| Forms         | React Hook Form with `@hookform/resolvers/zod`    |                                               |
| Data and auth | Supabase Postgres, Auth, Storage                  | `@supabase/ssr` for cookie sessions           |
| Tests         | Vitest, Testing Library, PGlite                   | PGlite runs the real migrations in-process    |
| Formatting    | Prettier                                          |                                               |

No paid service is required. Supabase's free tier covers the foundation.

## Layers

```
app/                  Routes and page composition only (Server Components by default)
components/
  ui/                 Presentational primitives (Button, DataTable, EmptyState, ...)
  forms/              Form components (React Hook Form + Zod), client components
  layout/             App shell, navigation, user menu
config/               Navigation definition (single source)
lib/
  auth/               Session helpers, Server Actions for sign-in/out, safe redirects
  profile/            Profile data access (server only)
  supabase/           Clients: browser, server, proxy; public config parsing
  money/              Paise arithmetic (pure, unit tested)
  quotations/         Pricing rules: effective price, GST split (pure, unit tested)
  validation/         Zod schemas for user input
supabase/migrations/  Ordered SQL, the source of truth for the schema
```

Rules that follow from the layering:

- Pages do not run business rules. They load data and pass it to components.
- Components do not call the database directly. Forms call Server Actions; reads happen in
  server modules.
- Business rules live in `lib/money` and `lib/quotations`. Components import them; they never
  duplicate them.

## Request flow

1. **Proxy** (`src/proxy.ts` → `lib/supabase/proxy.ts`) runs on every request, except static assets.
   - Refreshes the Supabase session cookies.
   - Anonymous visitors on protected paths go to `/login?next=<path>`.
   - Signed-in users on `/login` go to `/dashboard`.
   - When Supabase is not configured, protected paths go to `/login?error=config`.
2. **Dashboard layout** (`app/(dashboard)/layout.tsx`) calls `requireUser()`. This is the
   authoritative check. The layout is dynamic, so it is never served from a cache.
3. **Pages** run as the signed-in user. Every query runs under that user's JWT, so RLS applies.
4. **Mutations** go through Server Actions. Each validates input with Zod again on the server,
   then relies on RLS and the database constraints.

## Authentication

- Sign-in uses `signInWithPassword`. The action returns one generic message for any failure,
  so accounts cannot be enumerated.
- Self-registration is absent (CLAUDE.md requires a discussion first). `supabase/config.toml`
  sets `enable_signup = false`. The sign-up trigger in migration 0001 remains, so profiles are created
  for accounts the owner invites.
- `getCurrentUser()` calls `auth.getUser()`, which validates the token with Supabase Auth.
  `getSession()` is never used for decisions.
- Post-login redirects use `safeNextPath()`, which accepts only same-site relative paths.
- Sign-out is a Server Action that clears the cookies and redirects to `/login`.
- Sessions expire from the login page: `?error=session` shows a notice.

## Security model

Single user today, with ownership built in from the start:

- Every business row has `owner_id`. RLS allows a row only when `owner_id = auth.uid()`.
- Child rows reference their parent with a composite key `(parent_id, owner_id)`. The database
  rejects a link to another owner's record even if a client sends a forged id.
- `anon` has no table access. Storage objects are private, and access is limited to the owner's folder.
- The audit trail is append-only and readable only by its owner.
- Business rules that protect financial history (locked quotations) are enforced by triggers, not
  by the UI. See DATABASE.md.

Frontend hiding is never treated as security. The tests in `tests/db/ownership.test.ts` run as real
Postgres roles under RLS and assert that cross-user reads, writes, forged owners and cross-owner
references all fail.

## Money

- Storage: `NUMERIC(14,2)` for rupee amounts, `NUMERIC(14,3)` for quantities, `NUMERIC(5,2)` for GST rates.
- Computation: `lib/money/money.ts` holds money as a `bigint` count of paise. Quantities are thousandths.
  Rounding is half away from zero, applied once per calculation.
- Parsing: `parseRupees` rejects anything beyond two decimals. Zod's `rupeeInputSchema` wraps it for forms.
- The app never uses floating-point for money. `number` values appear only in display formatting of
  database results that have already been validated.

## Quoted and negotiated prices

Quoted and negotiated prices are separate columns. A quotation's header and items are locked once it
leaves draft. See DATABASE.md for the rules, and `tests/db/quotation-history.test.ts` for the tests.

## Decisions and trade-offs

| Decision                     | Reason                                                                               | Trade-off                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Proxy plus layout check      | Proxy is fast but optimistic; the layout is authoritative (Next.js guidance)         | Two checks to keep in step                                 |
| Composite owner FKs          | The database enforces cross-owner safety even if RLS is misconfigured                | Slightly longer DDL                                        |
| Hand-written shadcn-style UI | No registry access during setup; the API matches shadcn so components can be swapped | Components must be maintained here                         |
| PGlite for DB tests          | Runs the real migrations in-process; no Docker needed in CI                          | Not a real Supabase instance; Auth and Storage are stubbed |
| BigInt money                 | Exact arithmetic without a dependency                                                | Callers must convert at the edges                          |
| Dynamic dashboard routes     | Pages depend on the signed-in user, so no caching                                    | No static pages in the app                                 |
| No `cacheComponents`         | Simpler per-request cookie access                                                    | Revisit when performance needs it                          |

## Deferred

Offline capture (IndexedDB, PWA), AI features, email invitations, multi-owner collaboration,
and the business modules themselves. Each is listed in CLAUDE.md section 11.
