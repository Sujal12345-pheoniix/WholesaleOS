import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

/**
 * Price-list documents (migration 0013): a dealer's list must name its dealer, the shop's own
 * list must not, stored files must sit in the owner's folder, and one owner never sees another's
 * documents or extracted lines.
 */
describe("price-list documents", () => {
  let t: TestDb;
  let supplier: string;
  let docId: string;

  function baseDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "dealer_quote",
      file_name: "karol-bagh.pdf",
      mime_type: "application/pdf",
      size_bytes: 120000,
      storage_resource_type: "raw",
      status: "uploaded",
      ...overrides,
    };
  }

  async function insertDoc(owner: string, fields: Record<string, unknown>): Promise<string> {
    const row: Record<string, unknown> = {
      storage_public_id: owner + "/documents/" + crypto.randomUUID(),
      ...fields,
    };
    const keys = Object.keys(row);
    const placeholders = keys.map((_, index) => "$" + String(index + 1));
    const sql =
      "insert into public.source_documents (" +
      keys.join(", ") +
      ") values (" +
      placeholders.join(", ") +
      ") returning id";
    const result = await t.db.query<{ id: string }>(sql, Object.values(row));
    return result.rows[0].id;
  }

  beforeAll(async () => {
    t = await createTestDb();
    await t.createAuthUser(ALICE, "alice@example.test");
    await t.createAuthUser(BOB, "bob@example.test");
    await t.asUser(ALICE);
    supplier = (
      await t.db.query<{ id: string }>(
        "insert into public.suppliers (name) values ('Karol Bagh Traders') returning id",
      )
    ).rows[0].id;
    docId = await insertDoc(ALICE, baseDoc({ supplier_id: supplier }));
  });

  afterAll(async () => {
    await t.close();
  });

  it("accepts a dealer list with its dealer and a product list without one", async () => {
    await expect(insertDoc(ALICE, baseDoc({ supplier_id: supplier }))).resolves.toBeTypeOf("string");
    await expect(
      insertDoc(
        ALICE,
        baseDoc({
          kind: "own_catalog",
          file_name: "my-list.jpg",
          mime_type: "image/jpeg",
          storage_resource_type: "image",
        }),
      ),
    ).resolves.toBeTypeOf("string");
  });

  it("refuses a dealer list with no dealer, and a product list with one", async () => {
    await expect(insertDoc(ALICE, baseDoc({ supplier_id: null }))).rejects.toThrow(
      /source_documents_kind_supplier/,
    );
    await expect(insertDoc(ALICE, baseDoc({ kind: "own_catalog", supplier_id: supplier }))).rejects.toThrow(
      /source_documents_kind_supplier/,
    );
  });

  it("refuses a stored file outside the owner's folder", async () => {
    await expect(
      insertDoc(ALICE, baseDoc({ supplier_id: supplier, storage_public_id: BOB + "/documents/x" })),
    ).rejects.toThrow(/source_documents_owner_folder/);
  });

  it("refuses a file over 10 MB and a type that is not allowed", async () => {
    await expect(insertDoc(ALICE, baseDoc({ supplier_id: supplier, size_bytes: 10485761 }))).rejects.toThrow(
      /size_bytes/,
    );
    await expect(
      insertDoc(ALICE, baseDoc({ supplier_id: supplier, mime_type: "text/html" })),
    ).rejects.toThrow(/mime_type/);
  });

  it("refuses two lines with the same number on one document", async () => {
    await t.db.query(
      "insert into public.extracted_lines (document_id, line_no, description) values ($1, 1, 'Basmati 5 kg')",
      [docId],
    );
    await expect(
      t.db.query(
        "insert into public.extracted_lines (document_id, line_no, description) values ($1, 1, 'Duplicate')",
        [docId],
      ),
    ).rejects.toThrow(/extracted_lines_line_per_document/);
  });

  it("refuses to link a line to another owner's product", async () => {
    await t.asUser(ALICE);
    const category = (
      await t.db.query<{ id: string }>("insert into public.categories (name) values ('Pulses') returning id")
    ).rows[0].id;
    const product = (
      await t.db.query<{ id: string }>(
        "insert into public.products (name, category_id) values ('Toor dal', $1) returning id",
        [category],
      )
    ).rows[0].id;
    const variant = (
      await t.db.query<{ id: string }>(
        "insert into public.product_variants (product_id, specification, pack_size, pack_unit) values ($1, '1 kg', 1, 'kg') returning id",
        [product],
      )
    ).rows[0].id;

    await t.asUser(BOB);
    await expect(
      t.db.query(
        "insert into public.extracted_lines (document_id, line_no, description, chosen_variant_id) values ($1, 2, 'Toor', $2)",
        [docId, variant],
      ),
    ).rejects.toThrow();
  });

  it("hides one owner's documents and lines from another owner", async () => {
    await t.asUser(BOB);
    const docs = await t.db.query<{ id: string }>("select id from public.source_documents");
    const lines = await t.db.query<{ id: string }>("select id from public.extracted_lines");
    expect(docs.rows).toHaveLength(0);
    expect(lines.rows).toHaveLength(0);
  });

  it("lets the owner read her own documents", async () => {
    await t.asUser(ALICE);
    const docs = await t.db.query<{ id: string }>("select id from public.source_documents");
    expect(docs.rows.length).toBeGreaterThan(0);
  });
});
