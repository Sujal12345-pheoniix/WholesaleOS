import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

describe("migrations apply cleanly", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  it("creates every business table with row level security enabled", async () => {
    const { rows } = await t.db.query<{ relname: string; relrowsecurity: boolean }>(`
      select c.relname, c.relrowsecurity
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
    `);
    const tables = Object.fromEntries(rows.map((r) => [r.relname, r.relrowsecurity]));
    for (const name of [
      "profiles",
      "categories",
      "products",
      "product_variants",
      "suppliers",
      "supplier_contacts",
      "supplier_addresses",
      "quotations",
      "quotation_items",
      "audit_log",
    ]) {
      expect(tables[name], `${name} must have RLS enabled`).toBe(true);
    }
  });

  it("stores every money column as NUMERIC", async () => {
    const { rows } = await t.db.query<{ data_type: string; column_name: string }>(`
      select column_name, data_type from information_schema.columns
      where table_schema = 'public'
        and column_name in ('quoted_unit_price', 'negotiated_unit_price', 'freight_amount')
    `);
    expect(rows.length).toBe(3);
    for (const row of rows) expect(row.data_type).toBe("numeric");
  });
});
