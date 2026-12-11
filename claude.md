# WholesaleOS - Engineering Constitution

## 1. Product Mission

WholesaleOS is a mobile-first wholesale procurement,
supplier intelligence, inventory, sales and profit
management platform for an Indian trading business.

The primary user visits physical wholesale markets,
collects supplier quotations, negotiates prices,
purchases goods and resells them through wholesale
and retail channels.

Every feature must support this real business workflow.

## 2. Technology Stack

- Next.js App Router
- TypeScript strict mode
- Tailwind CSS
- shadcn/ui
- Supabase PostgreSQL
- Supabase Auth
- Supabase Storage
- Zod validation
- React Hook Form
- Progressive Web App
- IndexedDB for offline capture

Do not introduce additional infrastructure
without documenting the reason.

## 3. Architecture Rules

- Use modular, feature-based architecture.
- Separate UI, business logic and database access.
- Use server-side operations for sensitive mutations.
- Use typed database access.
- Validate all external and user input.
- Use PostgreSQL NUMERIC for monetary values.
- Never use JavaScript floating-point arithmetic
  for financial calculations.
- Use database transactions for financial operations.
- Keep business calculations in reusable services.
- Never duplicate business rules across components.

## 4. Business Rules

- One product may have multiple variants.
- One product variant may have multiple suppliers.
- Every quotation must preserve its historical price.
- Never silently overwrite old quotations.
- Separate quoted price and negotiated price.
- Compare equivalent specifications only.
- Show the quotation date and supplier.
- Track MOQ, warranty, GST and freight.
- Never treat an unverified alternative as equivalent.
- Inventory changes must create stock movements.
- Never directly overwrite stock balances.
- Purchases increase stock only after goods receipt.
- Sales decrease stock through transactional operations.
- Returns must preserve financial and stock history.
- Profit must use actual cost of goods sold.
- Separate gross profit from net profit.

## 5. Security

- Enable RLS on every business table.
- Every business record must enforce ownership.
- Never expose service-role keys to the client.
- Never commit secrets or real business records.
- Validate ownership on every sensitive operation.
- Use private storage for supplier invoices.
- Maintain an audit trail for important mutations.
- Never bypass RLS for convenience.

## 6. Code Quality

- TypeScript strict mode must remain enabled.
- Avoid `any`.
- Avoid giant components.
- Use reusable components.
- Handle loading, empty and error states.
- Add meaningful error messages.
- Add unit tests for business calculations.
- Add integration tests for database operations.
- Do not suppress TypeScript or lint errors
  without a documented reason.
- Do not leave fake buttons or placeholder actions.

## 7. Financial Integrity

- Use decimal-safe calculations.
- Store currency values in NUMERIC columns.
- Define explicit rounding rules.
- Keep tax-inclusive and tax-exclusive amounts distinct.
- Store transaction snapshots of rates and descriptions.
- Reconcile payments against invoices.
- Never calculate profit from selling price alone.
- Handle partial receipts and partial payments.

## 8. Development Workflow

Before implementing any milestone:

1. Inspect the existing codebase.
2. Read this file and project documentation.
3. Identify dependencies and risks.
4. Present an implementation plan.
5. Implement in small, logical changes.
6. Run formatting and lint checks.
7. Run type checks.
8. Run relevant tests.
9. Review security and data integrity.
10. Summarize changed files and outstanding issues.

Never rewrite working architecture without
explaining the reason.

Never delete user data or migrations.

Never modify already-applied database migrations.
Create a new migration for every schema change.

## 9. Git Rules

- Use feature branches.
- Use descriptive commit messages.
- Never force-push to main.
- Never commit environment secrets.
- Keep main production-ready.
- Use pull requests for milestone review.

## 10. Definition of Done

A feature is complete only when:

- Its business workflow works.
- Database persistence works.
- Authorization is tested.
- Validation works.
- Error states are handled.
- Responsive layout works.
- Automated tests pass.
- Documentation is updated.
- No critical security issue remains.

## 11. Product Priorities

Priority 1: Products and suppliers.
Priority 2: Quotations and price comparisons.
Priority 3: Purchase orders and receiving.
Priority 4: Inventory management.
Priority 5: Sales and payments.
Priority 6: Profit and reporting.
Priority 7: Offline capture.
Priority 8: AI and external market intelligence.

Build a dependable business system before
adding advanced AI features.
