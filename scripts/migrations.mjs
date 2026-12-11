// Checks the Supabase migration folder before it reaches a database.
// Rules: names look like 0001_short_description.sql, numbers are unique and
// consecutive from 0001, and every file is a non-empty .sql file.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const NAME_PATTERN = /^(\d{4})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;

/**
 * @param {{ name: string, content: string }[]} files
 * @returns {string[]} list of problems; empty when the folder is valid
 */
export function validateMigrationFiles(files) {
  const problems = [];
  const seen = new Set();
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));

  sorted.forEach((file, index) => {
    const match = NAME_PATTERN.exec(file.name);
    if (!match) {
      problems.push(`"${file.name}" must match NNNN_snake_case_description.sql`);
      return;
    }

    const number = Number(match[1]);
    if (seen.has(number)) {
      problems.push(`duplicate migration number ${match[1]} ("${file.name}")`);
    }
    seen.add(number);

    if (number !== index + 1) {
      problems.push(
        `expected migration number ${String(index + 1).padStart(4, "0")} but found "${file.name}"`,
      );
    }

    if (file.content.trim().length === 0) {
      problems.push(`"${file.name}" is empty`);
    }
  });

  return problems;
}

/** Reads the real migrations folder and validates it. */
export function checkMigrationsDir(dir) {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .map((name) => ({ name, content: readFileSync(join(dir, name), "utf8") }));
  return validateMigrationFiles(files);
}

// Run as a CLI: `node scripts/migrations.mjs`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
  const problems = checkMigrationsDir(dir);
  if (problems.length > 0) {
    console.error("Migration check failed:");
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exit(1);
  }
  console.log("Migration check passed.");
}
