import { spawn } from "node:child_process";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createUser, resetDb } from "./helpers";
import { donate, makeDonor } from "./factories";

beforeEach(resetDb);

function runWorker(actorId: string, units: number): Promise<{ ok: boolean; bagIds?: string[]; code?: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "tests/integration/workers/issue-worker.ts", actorId, String(units)], {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", () => {
      const line = out.trim().split(/\r?\n/).filter((l) => l.startsWith("{")).pop();
      if (!line) return reject(new Error(`worker produced no result: ${err.slice(0, 500)}`));
      resolve(JSON.parse(line));
    });
  });
}

describe("multi-process issuance (separate OS processes, shared SQLite file)", () => {
  it("never allocates a bag to two issuances", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    for (let i = 0; i < 6; i++) await donate(staff, donor, { units: [{ expiresInDays: 10 + i }], override: true });

    const results = await Promise.all(Array.from({ length: 5 }, () => runWorker(staff.id, 2)));
    const succeeded = results.filter((r) => r.ok);
    const issuedBags = succeeded.flatMap((r) => r.bagIds ?? []);
    expect(new Set(issuedBags).size).toBe(issuedBags.length); // no bag twice
    expect(succeeded.length).toBeLessThanOrEqual(3);
    for (const r of results.filter((x) => !x.ok)) expect(r.code).toMatch(/INSUFFICIENT_STOCK|CONFLICT/);

    const allocations = await db.issuanceAllocation.findMany();
    expect(new Set(allocations.map((a) => a.unitId)).size).toBe(allocations.length);
    expect(await db.inventoryUnit.count({ where: { status: "USED" } })).toBe(allocations.length);
    expect(allocations.length).toBe(issuedBags.length);
  }, 60_000);
});
