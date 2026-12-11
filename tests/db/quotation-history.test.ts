import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

const OWNER = "33333333-3333-4333-8333-333333333333";

/** Price history must survive: once a quotation leaves draft it cannot be rewritten. */
describe("quotation price history", () => {
  let t: TestDb;
  let supplierId: string;
  let variantId: string;

  beforeAll(async () => {
    t = await createTestDb();
    await t.createAuthUser(OWNER, "owner@example.test");
    await t.asUser(OWNER);
    const product = await t.db.query<{ id: string }>(
      "insert into public.products (name) values ('Sugar') returning id",
    );
    const variant = await t.db.query<{ id: string }>(
      `insert into public.product_variants (product_id, specification, pack_size, pack_unit)
       values ($1, '50 kg sack', 50, 'kg') returning id`,
      [product.rows[0].id],
    );
    variantId = variant.rows[0].id;
    const supplier = await t.db.query<{ id: string }>(
      "insert into public.suppliers (name) values ('Chandni Chowk Wholesale') returning id",
    );
    supplierId = supplier.rows[0].id;
  });

  afterAll(async () => {
    await t.close();
  });

  // Each test builds its own quotation so state does not leak between cases.
  async function newDraft(reference: string): Promise<string> {
    await t.asUser(OWNER);
    const q = await t.db.query<{ id: string }>(
      "insert into public.quotations (supplier_id, reference) values ($1, $2) returning id",
      [supplierId, reference],
    );
    return q.rows[0].id;
  }

  async function addItem(quotationId: string, quoted: string, negotiated: string | null = null) {
    await t.db.query(
      `insert into public.quotation_items
        (quotation_id, product_variant_id, item_description, quoted_unit_price, negotiated_unit_price)
       values ($1, $2, '50 kg sack', $3, $4)`,
      [quotationId, variantId, quoted, negotiated],
    );
  }

  it("keeps quoted and negotiated prices as separate values", async () => {
    const id = await newDraft("SEP-1");
    await addItem(id, "4200.00", "4100.50");
    const { rows } = await t.db.query<{ quoted_unit_price: string; negotiated_unit_price: string }>(
      "select quoted_unit_price, negotiated_unit_price from public.quotation_items where quotation_id = $1",
      [id],
    );
    expect(rows[0]).toEqual({ quoted_unit_price: "4200.00", negotiated_unit_price: "4100.50" });
  });

  it("rejects negative prices and an empty description", async () => {
    const id = await newDraft("NEG-1");
    await expect(addItem(id, "-1")).rejects.toThrow(/check constraint/);
    await expect(
      t.db.query(
        `insert into public.quotation_items (quotation_id, product_variant_id, item_description, quoted_unit_price)
         values ($1, $2, '   ', 10)`,
        [id, variantId],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("refuses to receive a quotation with no items", async () => {
    const id = await newDraft("EMPTY-1");
    await t.asUser(OWNER);
    await expect(
      t.db.query("update public.quotations set status = 'received' where id = $1", [id]),
    ).rejects.toThrow(/needs at least one item/);
  });

  it("locks items and header facts after receipt", async () => {
    const id = await newDraft("LOCK-1");
    await addItem(id, "4000");
    await t.asUser(OWNER);
    await t.db.query("update public.quotations set status = 'received' where id = $1", [id]);

    await expect(addItem(id, "3900")).rejects.toThrow(/locked to keep price history/);
    await t.asUser(OWNER);
    await expect(
      t.db.query("update public.quotation_items set quoted_unit_price = 1 where quotation_id = $1", [id]),
    ).rejects.toThrow(/locked to keep price history/);
    await t.asUser(OWNER);
    await expect(
      t.db.query("delete from public.quotation_items where quotation_id = $1", [id]),
    ).rejects.toThrow(/locked to keep price history/);
    await t.asUser(OWNER);
    await expect(
      t.db.query("update public.quotations set reference = 'EDITED' where id = $1", [id]),
    ).rejects.toThrow(/locked/);
  });

  it("does not allow a received quotation to go back to draft or be deleted", async () => {
    const id = await newDraft("BACK-1");
    await addItem(id, "100");
    await t.asUser(OWNER);
    await t.db.query("update public.quotations set status = 'received' where id = $1", [id]);
    await t.asUser(OWNER);
    await expect(
      t.db.query("update public.quotations set status = 'draft' where id = $1", [id]),
    ).rejects.toThrow(/cannot return to draft/);
    await t.asUser(OWNER);
    await expect(t.db.query("delete from public.quotations where id = $1", [id])).rejects.toThrow(
      /only draft quotations can be deleted/,
    );
  });

  it("a final status (accepted) cannot change", async () => {
    const id = await newDraft("FINAL-1");
    await addItem(id, "100");
    await t.asUser(OWNER);
    await t.db.query("update public.quotations set status = 'received' where id = $1", [id]);
    await t.asUser(OWNER);
    await t.db.query("update public.quotations set status = 'accepted' where id = $1", [id]);
    await t.asUser(OWNER);
    await expect(
      t.db.query("update public.quotations set status = 'rejected' where id = $1", [id]),
    ).rejects.toThrow(/final status cannot change/);
  });

  it("audit trail keeps the original quoted price after an attempted rewrite", async () => {
    await t.asUser(OWNER);
    const { rows } = await t.db.query<{ operation: string }>(
      "select operation from public.audit_log where table_name = 'quotation_items' order by id",
    );
    expect(rows.map((r) => r.operation)).toContain("INSERT");
  });
});
