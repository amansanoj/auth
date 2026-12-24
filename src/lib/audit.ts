import { and, desc, eq, like, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { auditLog } from "../db/schema";

export interface AuditLogInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  outcome?: "success" | "failure" | "denied";
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

const REDACTED_KEYS = new Set([
  "password",
  "secret",
  "clientsecret",
  "token",
  "hash",
  "privatekey",
  "backupcodes",
  "recoverycodes",
]);

function sanitizeMetadata(
  meta: Record<string, unknown> | undefined,
): Record<string, unknown> | null {
  if (!meta) return null;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return Object.keys(clean).length ? clean : null;
}

export async function logAuditEvent(
  db: DrizzleD1Database<typeof schema>,
  input: AuditLogInput,
): Promise<void> {
  try {
    await db.insert(auditLog).values({
      id: crypto.randomUUID(),
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      outcome: input.outcome ?? "success",
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 256) : null,
      metadata: sanitizeMetadata(input.metadata),
      createdAt: new Date(),
    });
  } catch {
    console.error("[audit] failed to record audit log", input.action);
  }
}

export interface AuditQueryFilters {
  q?: string;
  action?: string;
  targetType?: string;
  actorId?: string;
  limit?: number;
  offset?: number;
}

export async function queryAuditLogs(
  db: DrizzleD1Database<typeof schema>,
  filters: AuditQueryFilters = {},
) {
  const conditions = [];
  if (filters.action) conditions.push(eq(auditLog.action, filters.action));
  if (filters.targetType) conditions.push(eq(auditLog.targetType, filters.targetType));
  if (filters.actorId) conditions.push(eq(auditLog.actorId, filters.actorId));
  if (filters.q?.trim()) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        like(auditLog.action, pattern),
        like(auditLog.actorEmail, pattern),
        like(auditLog.targetLabel, pattern),
        like(auditLog.targetId, pattern),
      ),
    );
  }

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
  const offset = Math.max(filters.offset ?? 0, 0);

  return db
    .select()
    .from(auditLog)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.createdAt))
    .limit(limit)
    .offset(offset);
}
