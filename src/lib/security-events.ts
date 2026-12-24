import { desc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { securityEvent } from "../db/schema";

export type SecurityEventType =
  | "sign_in"
  | "sign_in_failed"
  | "sign_out"
  | "email_verified"
  | "email_change_requested"
  | "email_changed"
  | "password_changed"
  | "password_reset_requested"
  | "password_reset_completed"
  | "passkey_added"
  | "passkey_removed"
  | "mfa_enabled"
  | "mfa_disabled"
  | "recovery_codes_regenerated"
  | "session_revoked"
  | "other_sessions_revoked"
  | "oauth_consent_granted"
  | "oauth_consent_revoked"
  | "account_exported"
  | "avatar_updated"
  | "avatar_removed"
  | "admin_client_created"
  | "admin_client_updated"
  | "admin_client_secret_rotated"
  | "admin_client_deleted";

export interface LogSecurityEventInput {
  userId: string;
  eventType: SecurityEventType;
  description: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logSecurityEvent(
  db: DrizzleD1Database<typeof schema>,
  input: LogSecurityEventInput,
): Promise<void> {
  try {
    await db.insert(securityEvent).values({
      id: crypto.randomUUID(),
      userId: input.userId,
      eventType: input.eventType,
      description: input.description,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 256) : null,
      metadata: input.metadata ?? null,
      createdAt: new Date(),
    });
  } catch {
    console.error("[security-event] failed to record event", input.eventType);
  }
}

export async function listSecurityEvents(
  db: DrizzleD1Database<typeof schema>,
  userId: string,
  limit = 50,
  offset = 0,
) {
  return db
    .select()
    .from(securityEvent)
    .where(eq(securityEvent.userId, userId))
    .orderBy(desc(securityEvent.createdAt))
    .limit(Math.min(limit, 100))
    .offset(Math.max(offset, 0));
}
