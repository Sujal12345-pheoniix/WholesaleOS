import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

const num = (value: unknown) => Number(value);

/**
 * Financial workflows against real migrations: purchasing, goods receipt, stock,
 * confirmed sales at cost, returns, payments, expenses and profit. Every money
 * figure asserted here is a rule from CLAUDE.md sections 4 and 7.
 */
describe("purchasing, stock, sales and payments", () => {
  let t: TestDb;
  let variant: string;
  let supplier: string;
  let customer: string;
  let po1: string;
  let po1Line: string;
  let po2: string;
  let so1: string;
  let so1Line: string;
  let so2: string;

  beforeAll(async () => {
    t = await createTestDb();
    await t.createAuthUser(ALICE, "alice@example.test");
    await t.createAuthUser(BOB, "bob@example.test");

    await t.asUser(ALICE);
    const cat = await t.db.query<{ id: string }>(
      "insert into public.categories (name) values ('Grains') returning id",
    );
    const product = await t.db.query<{ id: string }>(
      "insert into public.products (name, category_id) values ('Basmati', $1) returning id",
      [cat.rows[0].id],
    );
    variant = (
      await t.db.query<{ id: string }>(
        `insert into public.product_variants (product_id, specification, pack_size, pack_unit)
         values ($1, '5 kg bag', 5, 'kg') returning id`,
        [product.rows[0].id],
      )
    ).rows[0].id;
    supplier = (
      await t.db.query<{ id: string }>(
        "insert into public.suppliers (name, market_area) values ('Karol Bagh Traders', 'Karol Bagh') returning id",
      )
    ).rows[0].id;
    customer = (
      await t.db.query<{ id: string }>(
        "insert into public.customers (name) values ('Sharma Store') returning id",
      )
    ).rows[0].id;

    // Purchase order: 10 bags at 300 + 5% GST.
    po1 = (
      await t.db.query<{ id: string }>(
        "insert into public.purchase_orders (supplier_id) values ($1) returning id",
        [supplier],
      )
    ).rows[0].id;
    po1Line = (
      await t.db.query<{ id: string }>(
        `insert into public.purchase_order_items (purchase_order_id, product_variant_id, quantity_ordered, unit_price, gst_rate)
         values ($1, $2, 10, 300, 5) returning id`,
        [po1, variant],
      )
    ).rows[0].id;

    // Sales order 1: 3 bags at 400 + 12% GST. Sales order 2 asks for more than will be in stock.
    so1 = (
      await t.db.query<{ id: string }>(
        "insert into public.sales_orders (customer_id) values ($1) returning id",
        [customer],
      )
    ).rows[0].id;
    so1Line = (
      await t.db.query<{ id: string }>(
        `insert into public.sales_order_items (sales_order_id, product_variant_id, quantity, unit_price, gst_rate)
         values ($1, $2, 3, 400, 12) returning id`,
        [so1, variant],
      )
    ).rows[0].id;
    so2 = (
      await t.db.query<{ id: string }>(
        "insert into public.sales_orders (customer_id) values ($1) returning id",
        [customer],
      )
    ).rows[0].id;
    await t.db.query(
      `insert into public.sales_order_items (sales_order_id, product_variant_id, quantity, unit_price, gst_rate)
       values ($1, $2, 6, 400, 12)`,
      [so2, variant],
    );

    po2 = (
      await t.db.query<{ id: string }>(
        "insert into public.purchase_orders (supplier_id) values ($1) returning id",
        [supplier],
      )
    ).rows[0].id;
    await t.asAdmin();
  });

  afterAll(async () => {
    await t.close();
  });

  it("locks purchase lines once the order is placed", async () => {
    await t.asUser(ALICE);
    await t.db.query("update public.purchase_orders set status = 'placed' where id = $1", [po1]);
    await expect(
      t.db.query(
        `insert into public.purchase_order_items (purchase_order_id, product_variant_id, quantity_ordered, unit_price)
         values ($1, $2, 1, 1)`,
        [po1, variant],
      ),
    ).rejects.toThrow(/lines are locked/);
  });

  it("refuses to place an order without lines", async () => {
    await t.asUser(ALICE);
    await expect(
      t.db.query("update public.purchase_orders set status = 'placed' where id = $1", [po2]),
    ).rejects.toThrow(/Add at least one line/);
  });

  it("does not let the client change status to received directly", async () => {
    await t.asUser(ALICE);
    await expect(
      t.db.query("update public.purchase_orders set status = 'received' where id = $1", [po1]),
    ).rejects.toThrow(/Goods must be received/);
  });

  it("increases stock only through goods receipt, valued at the agreed price", async () => {
    await t.asUser(ALICE);
    await t.db.query("select public.receive_goods($1, $2::jsonb)", [
      po1,
      JSON.stringify([{ purchaseOrderItemId: po1Line, quantity: "4" }]),
    ]);
    const balance = await t.db.query<{ quantity_on_hand: string; value_on_hand: string }>(
      "select quantity_on_hand, value_on_hand from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(4);
    expect(num(balance.rows[0].value_on_hand)).toBe(1200);
    const order = await t.db.query<{ status: string }>(
      "select status from public.purchase_orders where id = $1",
      [po1],
    );
    expect(order.rows[0].status).toBe("received_partial");
  });

  it("never receives more than the order quantity on a line", async () => {
    await t.asUser(ALICE);
    await expect(
      t.db.query("select public.receive_goods($1, $2::jsonb)", [
        po1,
        JSON.stringify([{ purchaseOrderItemId: po1Line, quantity: "7" }]),
      ]),
    ).rejects.toThrow(/Cannot receive 7(\.0+)?: only 6(\.0+)? remaining/);
  });

  it("closes the order when the last of the goods arrives", async () => {
    await t.asUser(ALICE);
    await t.db.query("select public.receive_goods($1, $2::jsonb)", [
      po1,
      JSON.stringify([{ purchaseOrderItemId: po1Line, quantity: "6" }]),
    ]);
    const order = await t.db.query<{ status: string }>(
      "select status from public.purchase_orders where id = $1",
      [po1],
    );
    expect(order.rows[0].status).toBe("received");
    const balance = await t.db.query<{ quantity_on_hand: string }>(
      "select quantity_on_hand from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(10);
  });

  it("forbids direct writes to the stock ledger and makes movements permanent", async () => {
    await t.asUser(ALICE);
    await expect(
      t.db.query(
        `insert into public.stock_movements (product_variant_id, movement_type, quantity, value)
         values ($1, 'adjustment', 99, 0)`,
        [variant],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(t.db.query("delete from public.stock_movements")).rejects.toThrow(/permission denied/);
  });

  it("requires an explanation for a stock adjustment and keeps stock valued at average cost", async () => {
    await t.asUser(ALICE);
    await expect(t.db.query("select public.adjust_stock($1, -1, '  ')", [variant])).rejects.toThrow(
      /Explain the adjustment/,
    );
    await t.db.query("select public.adjust_stock($1, -2, 'Damaged in transit')", [variant]);
    const balance = await t.db.query<{ quantity_on_hand: string; average_cost: string }>(
      "select quantity_on_hand, average_cost from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(8);
    expect(num(balance.rows[0].average_cost)).toBe(300);
  });

  it("confirms a sale at the average cost and reduces stock", async () => {
    await t.asUser(ALICE);
    await t.db.query("select public.confirm_sale($1)", [so1]);
    const line = await t.db.query<{ unit_cost: string }>(
      "select unit_cost from public.sales_order_items where id = $1",
      [so1Line],
    );
    expect(num(line.rows[0].unit_cost)).toBe(300);
    const balance = await t.db.query<{ quantity_on_hand: string }>(
      "select quantity_on_hand from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(5);
  });

  it("refuses a sale larger than stock and leaves the sale as a draft", async () => {
    await t.asUser(ALICE);
    await expect(t.db.query("select public.confirm_sale($1)", [so2])).rejects.toThrow(/Not enough stock/);
    const status = await t.db.query<{ status: string }>(
      "select status from public.sales_orders where id = $1",
      [so2],
    );
    expect(status.rows[0].status).toBe("draft");
    const balance = await t.db.query<{ quantity_on_hand: string }>(
      "select quantity_on_hand from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(5);
  });

  it("ignores a client-supplied cost on a sale line", async () => {
    await t.asUser(ALICE);
    const so3 = (
      await t.db.query<{ id: string }>(
        "insert into public.sales_orders (customer_id) values ($1) returning id",
        [customer],
      )
    ).rows[0].id;
    const line = await t.db.query<{ unit_cost: string }>(
      `insert into public.sales_order_items (sales_order_id, product_variant_id, quantity, unit_price, gst_rate, unit_cost)
       values ($1, $2, 1, 400, 0, 1) returning unit_cost`,
      [so3, variant],
    );
    expect(num(line.rows[0].unit_cost)).toBe(0);
  });

  it("records a return at the original cost and cannot return more than was sold", async () => {
    await t.asUser(ALICE);
    await t.db.query("select public.record_sales_return($1, $2::jsonb, 'Wrong grade')", [
      so1,
      JSON.stringify([{ salesOrderItemId: so1Line, quantity: "1" }]),
    ]);
    const balance = await t.db.query<{ quantity_on_hand: string }>(
      "select quantity_on_hand from public.stock_balances where product_variant_id = $1",
      [variant],
    );
    expect(num(balance.rows[0].quantity_on_hand)).toBe(6);
    await expect(
      t.db.query("select public.record_sales_return($1, $2::jsonb, 'Again')", [
        so1,
        JSON.stringify([{ salesOrderItemId: so1Line, quantity: "3" }]),
      ]),
    ).rejects.toThrow(/only 2 can still be returned/);
  });

  it("reports gross and net profit from actual cost, with expenses taken separately", async () => {
    await t.asUser(ALICE);
    await t.db.query(
      "insert into public.expenses (category, description, amount) values ('Transport', 'Mandi van', 150)",
    );
    const summary = await t.db.query<Record<string, string>>(
      "select * from public.profit_summary(current_date - 1, current_date + 1)",
    );
    const row = summary.rows[0];
    // Sold 3 at 400 = 1200, one returned (400) => 800 net taxable. Cost 3 x 300 = 900, one returned => 600.
    expect(num(row.taxable_sales)).toBe(800);
    expect(num(row.gst_collected)).toBe(96);
    expect(num(row.cost_of_goods_sold)).toBe(600);
    expect(num(row.gross_profit)).toBe(200);
    expect(num(row.expenses)).toBe(150);
    expect(num(row.net_profit)).toBe(50);
    // Receivables: 896 billed on SO1 less nothing paid yet.
    expect(num(row.receivables)).toBe(896);
  });

  it("refuses a payment above the outstanding balance and accepts the exact balance", async () => {
    await t.asUser(ALICE);
    await t.db.query(
      "insert into public.payments (direction, amount, method, sales_order_id) values ('received', 500, 'cash', $1)",
      [so1],
    );
    await expect(
      t.db.query(
        "insert into public.payments (direction, amount, method, sales_order_id) values ('received', 500, 'cash', $1)",
        [so1],
      ),
    ).rejects.toThrow(/exceeds the outstanding balance/);
    await t.db.query(
      "insert into public.payments (direction, amount, method, sales_order_id) values ('received', 396, 'upi', $1)",
      [so1],
    );
    const balance = await t.db.query<{ balance: string }>(
      "select balance from public.sales_order_balances where sales_order_id = $1",
      [so1],
    );
    expect(num(balance.rows[0].balance)).toBe(0);
  });

  it("does not pay a supplier before the order is placed, and never edits a payment", async () => {
    await t.asUser(ALICE);
    await expect(
      t.db.query(
        "insert into public.payments (direction, amount, method, purchase_order_id) values ('paid', 100, 'bank_transfer', $1)",
        [po2],
      ),
    ).rejects.toThrow(/placed purchase orders/);
    await t.db.query(
      "insert into public.payments (direction, amount, method, purchase_order_id) values ('paid', 3150, 'bank_transfer', $1)",
      [po1],
    );
    await expect(t.db.query("update public.payments set amount = 1")).rejects.toThrow(
      /permission denied|permanent/,
    );
  });

  it("refuses to cancel a confirmed sale and allows cancelling a draft", async () => {
    await t.asUser(ALICE);
    await expect(t.db.query("select public.cancel_sale($1)", [so1])).rejects.toThrow(/Only draft sales/);
    await t.db.query("select public.cancel_sale($1)", [so2]);
    const status = await t.db.query<{ status: string }>(
      "select status from public.sales_orders where id = $1",
      [so2],
    );
    expect(status.rows[0].status).toBe("cancelled");
  });

  it("keeps one user's purchasing, sales and profit invisible to another", async () => {
    await t.asUser(BOB);
    const orders = await t.db.query("select id from public.sales_orders");
    expect(orders.rows).toHaveLength(0);
    const ledger = await t.db.query("select id from public.stock_movements");
    expect(ledger.rows).toHaveLength(0);
    await expect(t.db.query("select public.confirm_sale($1)", [so1])).rejects.toThrow(/Sale not found/);
    await expect(
      t.db.query("select public.receive_goods($1, $2::jsonb)", [
        po1,
        JSON.stringify([{ purchaseOrderItemId: po1Line, quantity: "1" }]),
      ]),
    ).rejects.toThrow(/Purchase order not found/);
    const summary = await t.db.query<Record<string, string>>(
      "select * from public.profit_summary(current_date - 1, current_date + 1)",
    );
    expect(num(summary.rows[0].taxable_sales)).toBe(0);
    await expect(
      t.db.query(
        "insert into public.payments (direction, amount, method, sales_order_id) values ('received', 1, 'cash', $1)",
        [so1],
      ),
    ).rejects.toThrow();
  });

  it("writes an audit entry for every financial mutation on the owner's records", async () => {
    await t.asUser(ALICE);
    const audit = await t.db.query<{ table_name: string }>(
      "select distinct table_name from public.audit_log order by table_name",
    );
    const tables = audit.rows.map((row) => row.table_name);
    expect(tables).toEqual(
      expect.arrayContaining(["sales_orders", "purchase_orders", "payments", "expenses"]),
    );
  });
});
