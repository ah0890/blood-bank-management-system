import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";

/** Creates a fresh, fully migrated SQLite database for the test run (never touches dev.db). */
export default function setup() {
  const dir = path.resolve(__dirname, ".tmp");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: "file:./tests/.tmp/test.db" },
  });
}
