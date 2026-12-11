# Database

PostgreSQL on Supabase. Migrations live in `supabase/migrations/` and are applied in filename order.

## Migrations

| File                                 | Adds                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0001_core_business.sql`             | `profiles`, `user_role` enum, `updated_at` trigger, sign-up profile trigger, RLS                                                                                 |
| `0002_catalog.sql`                   | `categories`, `products`, `product_variants` with ownership, constraints, RLS                                                                                    |
| `0003_supplier_crm.sql`              | `suppliers`, `supplier_contacts`, `supplier_addresses` with RLS                                                                                                  |
| `0004_quotations.sql`                | `quotations`, `quotation_items`, lifecycle triggers, RLS                                                                                                         |
| `0005_audit_log.sql`                 | `audit_log` and the audit trigger on eight business tables                                                                                                       |
| `0006_storage_supplier_invoices.sql` | Private `supplier-invoices` bucket and owner-folder policies                                                                                                     |
| `0007_profiles_role_guard.sql`       | Role-safe profile policy; `current_user_role()`; grants limited to `authenticated`                                                                               |
| `0008_quotation_attachments.sql`     | `quotation_attachments`: files stored under the owner's folder, RLS                                                                                              |
| `0009_market_visits.sql`             | `market_visits` and `market_visit_observations` with RLS                                                                                                         |
| `0010_purchasing_inventory.sql`      | Purchase orders and lines; goods receipts; `stock_movements` ledger; `receive_goods` and `adjust_stock` functions; stock and order balance views                 |
| `0011_sales_payments_expenses.sql`   | Customers, sales orders, `confirm_sale` / `cancel_sale`, returns, payments, expenses, financial views, `profit_summary`                                          |
| `0013_price_list_documents.sql`      | `source_documents` (dealer lists and own product lists, private Cloudinary files) and `extracted_lines` (lines read from a file, saved after review); RLS, audit |
| `0012_audit_new_tables.sql`          | Audit trigger on every business table added after `0005`                                                                                                         |

### Rules for migrations

- A migration that has been applied is never edited. Fix mistakes with a new migration.
- `0001` was an empty file in the initial commit. It was filled in before anything was linked to a
  database. If it has already run somewhere, do not change it. Add a new migration instead.
- Migrations are checked by `npm run db:check` for naming, order and non-empty content.
- Create new files with `npm run db:new -- <snake_case_name>`, which numbers them.
- Destructive statements (`drop`, `truncate`, column drops) need a separate, explicit review.
  None are present in the migrations.

## Ownership pattern

Every business table has:

```sql
owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade
```

and each parent has `unique (id, owner_id)`. Children reference parents with a composite key:

```sql
constraint quotations_supplier_fk foreign key (supplier_id, owner_id)
  references public.suppliers (id, owner_id)
```

so a quotation can only use a supplier with the same owner. RLS policies follow one pattern:

```sql
create policy "quotations_owner_all" on public.quotations for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
```

`anon` has no privileges on business tables. `authenticated` gets only the CRUD privileges the
policies allow.

## Tables

| Table                | Key constraints                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`           | PK = `auth.users.id`; `role` enum (`owner`, `manager`, `staff`); users cannot change their own role (WITH CHECK)                                                                  |
| `categories`         | Unique name per owner (case-insensitive); optional parent in the same owner; no self-parent                                                                                       |
| `products`           | Name required; HSN 4–8 digits; GST 0–100; optional category in the same owner                                                                                                     |
| `product_variants`   | Specification required; pack size > 0; unique spec per product; SKU unique per owner when set                                                                                     |
| `suppliers`          | Name required; unique name per owner; GSTIN format checked                                                                                                                        |
| `supplier_contacts`  | Name required; phone or email required; one primary contact per supplier (partial unique index)                                                                                   |
| `supplier_addresses` | Line 1, city, state required; PIN code 6 digits; one primary per supplier                                                                                                         |
| `quotations`         | Supplier required; status in `draft`, `received`, `accepted`, `rejected`, `expired`; INR only; valid-until on or after quoted-on                                                  |
| `quotation_items`    | One line per variant per quotation; quoted price >= 0; negotiated price >= 0 when present; MOQ > 0; GST 0–100; freight >= 0; warranty 0–120 months; description snapshot required |
| `audit_log`          | Append-only; written by a SECURITY DEFINER trigger; readable by the owner only                                                                                                    |
| `purchase_orders`    | Status `draft`, `placed`, `received_partial`, `received`, `cancelled`; lines locked once placed; only drafts deletable; status set by placing, cancelling and receiving only      |
| `goods_receipts`     | Written only by `receive_goods`; each line capped at the quantity still due; unit cost copied from the order line                                                                 |
| `stock_movements`    | Ledger: `receipt`, `sale`, `sale_return`, `adjustment`; signs enforced per type; stock may never go negative; rows can never be updated or deleted                                |
| `customers`          | Name required; unique name per owner; phone and GSTIN formats checked                                                                                                             |
| `sales_orders`       | Status `draft`, `confirmed`, `cancelled`; lines locked once confirmed; only `confirm_sale` can confirm a sale                                                                     |
| `sales_returns`      | Written only by `record_sales_return`; each line capped at the quantity still returnable; prices and cost copied from the sale                                                    |
| `payments`           | Append-only; received against a confirmed sale or paid against a placed order; never more than the outstanding balance                                                            |
| `expenses`           | Amount > 0; category and description required; editable (changes are audited)                                                                                                     |
| `market_visits`      | Visit date and market required; observations link to a product and seller optionally                                                                                              |

Money columns are `NUMERIC(14,2)`. Quantities are `NUMERIC(14,3)`. GST rates are `NUMERIC(5,2)`.

### Financial rules enforced in the database

- **Stock moves only through functions.** Receipts, sales, returns and adjustments are written by `receive_goods`, `confirm_sale`, `record_sales_return` and `adjust_stock`. Application roles cannot insert into `stock_movements` directly.
- **Cost is recorded when stock leaves.** `confirm_sale` values each line at the moving-average cost and stores it on the line. Returns reverse at that same cost, so profit always uses the cost actually sold.
- **Rounding is explicit.** A line's taxable value is rounded to the paisa, then GST is rounded to the paisa. The same rule is used in the views, the ledger and the reports.
- **Payments cannot exceed the balance.** The parent order is locked while the balance is checked. Payments are permanent; a correction is a new entry.
- **Business errors are readable.** Rules raise SQLSTATE `P0001` with a message written for the user; the app shows these messages, and hides every other database error.

## Quotation history rules

Enforced by triggers, not by the UI:

1. **Receiving needs items.** A draft cannot leave draft with zero lines.
2. **Locked after receipt.** Once a quotation is not in `draft`, its supplier, quoted date, currency,
   reference and valid-until cannot change.
3. **Items are locked too.** Lines can be added, changed or removed only while the parent is a draft.
   Moving a line to a different quotation is refused.
4. **One-way status.** `received` cannot return to `draft`. `accepted`, `rejected` and `expired` are final.
5. **Only drafts are deleted.**

Corrections are made by creating a new quotation. The old one stays, so the price history can be trusted.

## Audit trail

The `write_audit_entry()` trigger records INSERT, UPDATE and DELETE on eight business tables, with
the full old and new row as JSON, the owner, the acting user and the time. Application roles cannot
insert, update or delete audit rows. Only the trigger can write them.

## Storage

Bucket `supplier-invoices`: private, 10 MB limit, PDF/JPEG/PNG/WebP only. Objects are stored as
`<owner_id>/<supplier_id>/<file>`. Policies allow each user to read, write, update and delete only
objects under their own owner folder.

## Running the tests

`tests/db/` runs every migration in order against an in-memory Postgres (PGlite). Supabase's
`auth` and `storage` schemas and the `anon` and `authenticated` roles are stubbed in
`tests/db/harness.ts`. The stubs match the names and behaviour the migrations rely on. They are a
stand-in and do not replace testing against a real Supabase project.

## Security review

Checked for each table:

- RLS enabled, policies scoped to `auth.uid()`, `anon` revoked.
- Cross-owner foreign keys impossible through composite keys.
- Writes that try to forge `owner_id` rejected by WITH CHECK.
- Profiles: a user cannot change their own role.
- Audit rows cannot be forged or edited by application roles.
- Storage paths cannot be used to reach another owner's folder.

Open items (see the final report): the owner's role is currently a plain column, so a future
multi-user feature must add role-based policies before inviting anyone.

## Applying to Supabase

```powershell
npx supabase login
npx supabase link --project-ref <your-project-ref>
npm run db:push
```

Check the migration list with `npx supabase migration list` before pushing. Do not use `db reset`
against a remote project.
