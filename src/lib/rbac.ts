import { and, eq, isNull, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { user as userTable } from "../db/schema";

export type Role = "user" | "admin" | "superadmin";

export function normalizeRole(role: unknown): Role {
  if (role === "superadmin") return "superadmin";
  if (role === "admin") return "admin";
  return "user";
}

export function isAdminRole(role: unknown): boolean {
  return role === "admin" || role === "superadmin";
}

export function isSuperadminRole(role: unknown): boolean {
  return role === "superadmin";
}

export function canManageUser(actorRole: unknown, targetRole: unknown): boolean {
  const actor = normalizeRole(actorRole);
  const target = normalizeRole(targetRole);
  if (actor === "superadmin") return true;
  if (actor === "admin") return target === "user";
  return false;
}

export function canAssignRole(actorRole: unknown, newRole: Role): boolean {
  const actor = normalizeRole(actorRole);
  if (actor === "superadmin") return true;
  if (actor === "admin") return newRole === "user";
  return false;
}

export async function countActiveSuperadmins(
  db: DrizzleD1Database<typeof schema>,
): Promise<number> {
  const rows = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(
      and(
        eq(userTable.role, "superadmin"),
        or(eq(userTable.banned, false), isNull(userTable.banned)),
      ),
    );
  return rows.length;
}

export async function isLastActiveSuperadmin(
  db: DrizzleD1Database<typeof schema>,
  targetUserId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(
      and(
        eq(userTable.role, "superadmin"),
        or(eq(userTable.banned, false), isNull(userTable.banned)),
      ),
    );
  return rows.length <= 1 && rows.some((r) => r.id === targetUserId);
}
