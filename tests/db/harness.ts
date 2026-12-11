import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS_DIR = join(__dirname, "..", "..", "supabase", "migrations");

/**
 * Minimal stand-ins for the Supabase-managed schemas (auth, storage, and the
 * anon/authenticated roles). The real migrations run unchanged on top of them.
 */
const SUPABASE_STUBS = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  end $$;
  grant usage on schema public to anon, authenticated;

  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text,
    owner uuid
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects, storage.buckets to authenticated;
`;

export type TestDb = {
  db: PGlite;
  /** Run as a signed-in user, subject to RLS. */
  asUser: (userId: string) => Promise<void>;
  /** Run as the anonymous role, subject to RLS. */
  asAnon: () => Promise<void>;
  /** Run as the database owner (bypasses RLS). Used only to set up fixtures. */
  asAdmin: () => Promise<void>;
  /** Create an auth user, as Supabase Auth would. */
  createAuthUser: (id: string, email: string) => Promise<void>;
  close: () => Promise<void>;
};

export function listMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

/** Creates an in-memory Postgres with the Supabase stubs and every migration applied in order. */
export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const file of listMigrationFiles()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }

  return {
    db,
    async asUser(userId) {
      await db.exec(
        `reset role; select set_config('request.jwt.claim.sub', '${userId}', false); set role authenticated;`,
      );
    },
    async asAnon() {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`);
    },
    async asAdmin() {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
    },
    async createAuthUser(id, email) {
      await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    },
    async close() {
      await db.close();
    },
  };
}
