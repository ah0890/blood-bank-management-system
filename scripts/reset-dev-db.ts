/**
 * DEVELOPMENT ONLY — deletes the local SQLite database file and re-applies migrations.
 *   npm run db:reset-dev -- --yes
 * Refuses to run in production or for anything other than a local `file:` database.
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL ?? "";
if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset a database in production.");
if (!url.startsWith("file:")) throw new Error("Only local SQLite file databases can be reset with this script.");
if (!process.argv.includes("--yes")) {
  console.log(`This permanently deletes ${url} and all its data. Re-run with --yes to confirm:\n  npm run db:reset-dev -- --yes`);
  process.exit(1);
}
const file = path.resolve(process.cwd(), url.replace(/^file:/, ""));
for (const suffix of ["", "-journal", "-wal", "-shm"]) {
  if (existsSync(file + suffix)) rmSync(file + suffix);
}
console.log(`Deleted ${path.relative(process.cwd(), file)}. Applying migrations…`);
execSync("npx prisma migrate deploy", { stdio: "inherit" });
console.log("Done. Next: npm run db:seed (optional) and npm run admin:create.");
