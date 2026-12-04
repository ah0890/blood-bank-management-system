/**
 * Child process used by the multi-process concurrency test. Each worker tries to issue `units`
 * units of A+ whole blood against the shared test database and prints a JSON result line.
 * Run with: node --import tsx tests/integration/workers/issue-worker.ts <actorId> <units>
 */
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";

// `server-only` throws outside a React Server environment; stub it (mirrors vitest.config.mts).
const req = createRequire(path.join(process.cwd(), "package.json"));
const serverOnlyPath = req.resolve("server-only");
req.cache[serverOnlyPath] = { id: serverOnlyPath, filename: serverOnlyPath, loaded: true, exports: {} } as unknown as NodeJS.Module;

const [actorId, units] = process.argv.slice(2);

async function main() {
  const { issueBlood } = await import("@/server/services/issuance");
  const { todayBusinessDate } = await import("@/lib/domain/dates");
  const actor = { id: actorId, email: "worker@example.test", name: "Worker", role: "STAFF" as const };
  try {
    const r = await issueBlood(actor, {
      submissionKey: randomUUID(),
      patientName: "Worker Patient",
      hospital: "Worker Hospital",
      bloodGroup: "A_POS",
      component: "WHOLE_BLOOD",
      units: Number(units),
      issueDate: todayBusinessDate(process.env.APP_TIMEZONE ?? "Asia/Karachi"),
      purpose: "Concurrency test",
    });
    console.log(JSON.stringify({ ok: true, bagIds: r.bagIds }));
  } catch (e) {
    const code = (e as { code?: string }).code ?? (e instanceof Error ? e.message.slice(0, 80) : "ERR");
    console.log(JSON.stringify({ ok: false, code }));
  }
}

main().then(() => process.exit(0));
