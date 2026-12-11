# WholesaleOS

Wholesale procurement, supplier intelligence, inventory, sales and profit management for an
Indian trading business. The owner visits wholesale markets, collects supplier quotations,
negotiates prices, buys goods and resells them.

**Status:** Foundation milestone. Authentication, the protected application shell, the
database schema with row level security, and the test suite are in place. Business modules
(products entry, quotation capture, purchasing, sales) are the next milestones.

## Documentation

| Document                           | Contents                                                        |
| ---------------------------------- | --------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack, layers, request flow, security model, decisions          |
| [DATABASE.md](DATABASE.md)         | Schema, ownership rules, RLS, migrations, pricing history rules |
| [DEVELOPMENT.md](DEVELOPMENT.md)   | Local setup, commands, tests, deployment preparation            |
| [CLAUDE.md](claude.md)             | Engineering constitution (business and security rules)          |

## Quick start

```powershell
npm install
Copy-Item .env.example .env.local      # then fill in the two NEXT_PUBLIC_SUPABASE_ values
npm run dev                            # http://localhost:3000
```

Sign in with a user created in the Supabase dashboard (self-registration is off by design).
Without the two values the app still builds and runs; protected pages redirect to `/login`,
which explains what is missing.

## What works today

- Sign in and sign out (email and password), with one generic message for any failure.
- Every route except `/login` and `/auth/*` requires a session. Checked in the proxy and again in the layout.
- Products: create, edit, archive; manage variants (the unit quotations price).
- Suppliers: create, edit, archive; manage contacts with one primary per supplier.
- Settings page: edit your own display name. Role and email are read-only.
- Dashboard: real record counts for your own products, suppliers and quotations.
- Responsive shell: desktop sidebar, mobile drawer, grouped navigation.
- Database: ten tables with RLS, ownership enforcement, price-history guards, audit trail, private invoice bucket.

## What is not built yet

Every module in the navigation is built: products, suppliers, quotations, comparisons, market visits,
purchases, inventory, customers, sales, expenses and reports. Still to do: offline capture (IndexedDB and
the PWA shell), AI and external market intelligence (CLAUDE.md section 11, priority 8), category management,
supplier addresses, and archiving customers.

## Scripts

| Command                                     | Purpose                                                     |
| ------------------------------------------- | ----------------------------------------------------------- |
| `npm run dev`                               | Development server                                          |
| `npm run build`                             | Production build (compiles and type-checks)                 |
| `npm start`                                 | Serve the production build                                  |
| `npm test`                                  | Unit tests and database tests (Vitest)                      |
| `npm run typecheck`                         | TypeScript with strict mode                                 |
| `npm run lint`                              | ESLint                                                      |
| `npm run format` / `format:check`           | Prettier                                                    |
| `npm run check`                             | Everything above plus the migration check                   |
| `npm run db:check`                          | Validate migration file names and order                     |
| `npm run db:new -- <name>`                  | Create the next numbered migration                          |
| `npm run db:start` / `db:reset` / `db:push` | Supabase CLI: local stack, rebuild, apply to linked project |

## Security summary

- Row level security is on for every business table, with policies that compare `owner_id` to `auth.uid()`.
- Composite foreign keys stop a record from referencing another owner's parent record.
- Only the public anon key is used in the app. The service-role key is not referenced.
- Accounts are not self-service. Invitations and account creation are a deliberate later decision.
- See [ARCHITECTURE.md](ARCHITECTURE.md#security-model) and the review notes in [DATABASE.md](DATABASE.md#security-review).
