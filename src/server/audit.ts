import "server-only";
import type { Db, Tx } from "./db";

export type Actor = { id: string; email: string; name: string; role: "ADMIN" | "STAFF" };

export type AuditEntry = {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  /** Never include passwords, tokens, medical notes or full contact details. */
  metadata?: Record<string, unknown>;
};

/**
 * Appends an audit record. Audit rows are append-only: the application exposes no
 * update or delete path for them. Call inside the same transaction as the change.
 */
export async function writeAudit(client: Db | Tx, actor: Actor | null, entry: AuditEntry): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary.slice(0, 500),
      metadata: entry.metadata ? JSON.stringify(entry.metadata).slice(0, 4000) : null,
    },
  });
}
