import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Guards the rule "never expose service-role keys": the app must not reference them at all. */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("secrets", () => {
  it("no application source references the service-role key", () => {
    const root = join(__dirname, "..", "..");
    const files = [...walk(join(root, "src")), join(root, ".env.example")];
    const offenders = files.filter((file) => /SERVICE_ROLE|service_role/i.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});
