// Creates the next numbered migration: `npm run db:new -- add_products`
// Uses NNNN_name.sql numbering (not the CLI's timestamp names) so scripts/migrations.mjs stays valid.
import { readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
const description = process.argv[2];

if (!description || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(description)) {
  console.error("Usage: npm run db:new -- <snake_case_description>");
  process.exit(1);
}

const numbers = readdirSync(dir)
  .map((name) => /^(\d{4})_/.exec(name))
  .filter(Boolean)
  .map((match) => Number(match[1]));
const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(4, "0");
const file = `${next}_${description}.sql`;

writeFileSync(join(dir, file), `-- ${next}_${description}\n-- Describe the change and why it is needed.\n`, {
  flag: "wx",
});
console.log(`Created supabase/migrations/${file}`);
