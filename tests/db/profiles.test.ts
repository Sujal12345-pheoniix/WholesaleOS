import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

const USER = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";

describe("profiles", () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb();
    await t.createAuthUser(USER, "staff@example.test");
    await t.createAuthUser(OTHER, "other@example.test");
  });

  afterAll(async () => {
    await t.close();
  });

  it("creates a profile when an auth user is created", async () => {
    await t.asAdmin();
    const { rows } = await t.db.query<{ email: string; role: string }>(
      "select email, role from public.profiles where id = $1",
      [USER],
    );
    expect(rows).toEqual([{ email: "staff@example.test", role: "staff" }]);
  });

  it("lets a user update their own display name", async () => {
    await t.asUser(USER);
    const { rows } = await t.db.query<{ full_name: string }>(
      "update public.profiles set full_name = 'Asha' where id = $1 returning full_name",
      [USER],
    );
    expect(rows).toEqual([{ full_name: "Asha" }]);
    await t.asAdmin();
  });

  it("does not let a user promote themselves", async () => {
    await t.asUser(USER);
    await expect(
      t.db.query("update public.profiles set role = 'owner' where id = $1", [USER]),
    ).rejects.toThrow(/row-level security/);
    await t.asAdmin();
    const { rows } = await t.db.query<{ role: string }>("select role from public.profiles where id = $1", [
      USER,
    ]);
    expect(rows[0].role).toBe("staff");
  });

  it("does not let a user edit another user's profile", async () => {
    await t.asUser(USER);
    const { rows } = await t.db.query(
      "update public.profiles set full_name = 'Hacked' where id = $1 returning id",
      [OTHER],
    );
    expect(rows).toHaveLength(0);
    await t.asAdmin();
  });
});
