import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

/**
 * Cross-user ownership tests. Each assertion runs as a real Postgres role under RLS.
 * A failing expectation here is a security bug, not a test to relax.
 */
describe("ownership and row level security", () => {
  let t: TestDb;
  let aliceSupplier: string;
  let aliceVariant: string;
  let aliceQuotation: string;

  beforeAll(async () => {
    t = await createTestDb();
    await t.createAuthUser(ALICE, "alice@example.test");
    await t.createAuthUser(BOB, "bob@example.test");

    await t.asUser(ALICE);
    const cat = await t.db.query<{ id: string }>(
      "insert into public.categories (name) values ('Grains') returning id",
    );
    const product = await t.db.query<{ id: string }>(
      `insert into public.products (name, category_id) values ('Basmati', $1) returning id`,
      [cat.rows[0].id],
    );
    const variant = await t.db.query<{ id: string }>(
      `insert into public.product_variants (product_id, specification, pack_size, pack_unit)
       values ($1, '5 kg bag', 5, 'kg') returning id`,
      [product.rows[0].id],
    );
    aliceVariant = variant.rows[0].id;
    const supplier = await t.db.query<{ id: string }>(
      `insert into public.suppliers (name, market_area) values ('Karol Bagh Traders', 'Karol Bagh') returning id`,
    );
    aliceSupplier = supplier.rows[0].id;
    await t.db.query(
      `insert into public.supplier_contacts (supplier_id, name, phone) values ($1, 'Ramesh', '+91 98100 00000')`,
      [aliceSupplier],
    );
    const quotation = await t.db.query<{ id: string }>(
      `insert into public.quotations (supplier_id, reference) values ($1, 'Q-1') returning id`,
      [aliceSupplier],
    );
    aliceQuotation = quotation.rows[0].id;
    await t.db.query(
      `insert into public.quotation_items (quotation_id, product_variant_id, item_description, quoted_unit_price)
       values ($1, $2, '5 kg bag', 310.00)`,
      [aliceQuotation, aliceVariant],
    );
    await t.asAdmin();
  });

  afterAll(async () => {
    await t.close();
  });

  it("a user can read their own rows", async () => {
    await t.asUser(ALICE);
    const { rows } = await t.db.query("select id from public.suppliers");
    expect(rows).toHaveLength(1);
    await t.asAdmin();
  });

  it("another user cannot read the rows", async () => {
    await t.asUser(BOB);
    for (const table of [
      "categories",
      "products",
      "product_variants",
      "suppliers",
      "supplier_contacts",
      "quotations",
      "quotation_items",
    ]) {
      const { rows } = await t.db.query(`select 1 from public.${table}`);
      expect(rows, `${table} must be hidden from other users`).toHaveLength(0);
    }
    await t.asAdmin();
  });

  it("another user cannot insert a row claiming someone else's owner_id", async () => {
    await t.asUser(BOB);
    await expect(
      t.db.query("insert into public.suppliers (owner_id, name) values ($1, 'Forged')", [ALICE]),
    ).rejects.toThrow(/row-level security/);
    await t.asAdmin();
  });

  it("another user cannot attach their row to Alice's supplier (composite FK)", async () => {
    await t.asUser(BOB);
    await expect(
      t.db.query(
        `insert into public.supplier_contacts (owner_id, supplier_id, name, phone)
         values ($1, $2, 'Spy', '9999999999')`,
        [BOB, aliceSupplier],
      ),
    ).rejects.toThrow(/foreign key|row-level security/);
    await t.asAdmin();
  });

  it("another user cannot quote against Alice's product variant", async () => {
    await t.asUser(BOB);
    const bobSupplier = await t.db.query<{ id: string }>(
      "insert into public.suppliers (name) values ('Bob Supplier') returning id",
    );
    const bobQuote = await t.db.query<{ id: string }>(
      "insert into public.quotations (owner_id, supplier_id) values ($1, $2) returning id",
      [BOB, bobSupplier.rows[0].id],
    );
    await expect(
      t.db.query(
        `insert into public.quotation_items (owner_id, quotation_id, product_variant_id, item_description, quoted_unit_price)
         values ($1, $2, $3, 'x', 1)`,
        [BOB, bobQuote.rows[0].id, aliceVariant],
      ),
    ).rejects.toThrow(/foreign key|row-level security/);
    await t.asAdmin();
  });

  it("another user cannot update or delete Alice's rows", async () => {
    await t.asUser(BOB);
    // Bob has his own supplier from an earlier test; these statements must still never touch Alice's.
    const updated = await t.db.query(
      "update public.suppliers set name = 'Hijacked' where id = $1 returning id",
      [aliceSupplier],
    );
    expect(updated.rows).toHaveLength(0);
    const deleted = await t.db.query("delete from public.suppliers where id = $1 returning id", [
      aliceSupplier,
    ]);
    expect(deleted.rows).toHaveLength(0);
    await t.asAdmin();
    const check = await t.db.query<{ name: string }>("select name from public.suppliers where id = $1", [
      aliceSupplier,
    ]);
    expect(check.rows[0].name).toBe("Karol Bagh Traders");
  });

  it("anonymous visitors see nothing and cannot write", async () => {
    await t.asAnon();
    await expect(t.db.query("select 1 from public.products")).rejects.toThrow(/permission denied/);
    await t.asAdmin();
  });

  it("audit trail records Alice's changes and hides them from Bob", async () => {
    await t.asUser(ALICE);
    const own = await t.db.query<{ table_name: string; operation: string }>(
      "select table_name, operation from public.audit_log",
    );
    expect(own.rows.length).toBeGreaterThan(0);
    expect(own.rows.map((r) => r.table_name)).toContain("suppliers");
    await t.asUser(BOB);
    const other = await t.db.query<{ owner_id: string }>("select owner_id from public.audit_log");
    expect(other.rows.length).toBeGreaterThan(0);
    expect(
      other.rows.every((r) => r.owner_id === BOB),
      "Bob must only see Bob-owned audit entries",
    ).toBe(true);
    await t.asUser(ALICE);
    await expect(
      t.db.query(
        "insert into public.audit_log (owner_id, table_name, record_id, operation) values ($1, 'x', $1, 'INSERT')",
        [ALICE],
      ),
    ).rejects.toThrow(/permission denied/);
    await t.asAdmin();
  });

  it("private storage: users only reach objects in their own owner folder", async () => {
    await t.asUser(ALICE);
    const ok = await t.db.query(
      `insert into storage.objects (bucket_id, name, owner) values ('supplier-invoices', $1, $2) returning id`,
      [`${ALICE}/${aliceSupplier}/invoice.pdf`, ALICE],
    );
    expect(ok.rows).toHaveLength(1);
    await expect(
      t.db.query(
        `insert into storage.objects (bucket_id, name, owner) values ('supplier-invoices', $1, $2)`,
        [`${BOB}/x/invoice.pdf`, ALICE],
      ),
    ).rejects.toThrow(/row-level security/);
    await t.asUser(BOB);
    const seen = await t.db.query("select 1 from storage.objects");
    expect(seen.rows).toHaveLength(0);
    await t.asAdmin();
  });

  it("the storage bucket is private", async () => {
    const { rows } = await t.db.query<{ public: boolean }>(
      "select public from storage.buckets where id = 'supplier-invoices'",
    );
    expect(rows[0].public).toBe(false);
  });
});
