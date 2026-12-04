/**
 * Prepares the disposable E2E database: fresh file → migrations → staff accounts → synthetic seed.
 * Only ever touches tests/.tmp/e2e.db.
 */
import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { E2E_ADMIN, E2E_STAFF } from "./fixtures";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("tests/.tmp/e2e.db")) throw new Error("prepare.ts must run against tests/.tmp/e2e.db");

mkdirSync("tests/.tmp", { recursive: true });
for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(`tests/.tmp/e2e.db${suffix}`, { force: true });

const run = (cmd: string, extra: Record<string, string> = {}) =>
  execSync(cmd, { stdio: "inherit", env: { ...process.env, ...extra } });

run("npx prisma migrate deploy");
run("npx tsx scripts/create-admin.ts", { INITIAL_ADMIN_EMAIL: E2E_ADMIN.email, INITIAL_ADMIN_PASSWORD: E2E_ADMIN.password, INITIAL_ADMIN_NAME: "E2E Admin" });
run("npx tsx scripts/create-admin.ts --role STAFF", { INITIAL_ADMIN_EMAIL: E2E_STAFF.email, INITIAL_ADMIN_PASSWORD: E2E_STAFF.password, INITIAL_ADMIN_NAME: "E2E Staff" });
run("npx tsx prisma/seed.ts");
