import { and, eq, isNull, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { user as userTable } from "../db/schema";

export type Role = "user" | "manager" | "admin";

export function normalizeRole(role: unknown): Role {
  if (role === "admin") return "admin";
  if (role === "manager") return "manager";
  return "user";
}

export function isStaffRole(role: unknown): boolean {
  return role === "admin" || role === "manager";
}

export function isAdminRole(role: unknown): boolean {
  return role === "admin";
}

export function canManageUser(actorRole: unknown, targetRole: unknown): boolean {
  const actor = normalizeRole(actorRole);
  const target = normalizeRole(targetRole);
  if (actor === "admin") return true;
  if (actor === "manager") return target === "user";
  return false;
}

export function canAssignRole(actorRole: unknown, newRole: Role): boolean {
  const actor = normalizeRole(actorRole);
  if (actor === "admin") return true;
  if (actor === "manager") return newRole === "user";
  return false;
}

export async function countActiveAdmins(db: DrizzleD1Database<typeof schema>): Promise<number> {
  const rows = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(
      and(eq(userTable.role, "admin"), or(eq(userTable.banned, false), isNull(userTable.banned))),
    );
  return rows.length;
}

export async function isLastActiveAdmin(
  db: DrizzleD1Database<typeof schema>,
  targetUserId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(
      and(eq(userTable.role, "admin"), or(eq(userTable.banned, false), isNull(userTable.banned))),
    );
  return rows.length <= 1 && rows.some((r) => r.id === targetUserId);
}
