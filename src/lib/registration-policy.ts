import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { invitation, user as userTable } from "../db/schema";
import type { Env, RegistrationPolicy } from "../env";
import { getPlatformSettings } from "./platform-settings";
import { normalizeEmail, sha256Hex } from "./security";

export function getRegistrationPolicy(env: Env): RegistrationPolicy {
  const raw = (env.REGISTRATION_POLICY ?? "owner_only").trim().toLowerCase();
  if (
    raw === "allowlist" ||
    raw === "invite_only" ||
    raw === "public" ||
    raw === "owner_only" ||
    raw === "closed"
  ) {
    return raw;
  }
  return "owner_only";
}

export async function resolveEffectiveRegistrationPolicy(
  env: Env,
  db: DrizzleD1Database<typeof schema>,
): Promise<RegistrationPolicy> {
  const envPolicy = getRegistrationPolicy(env);
  if (envPolicy === "allowlist") return "allowlist";
  const settings = await getPlatformSettings(db, env);
  if (settings.registrationPolicy === "closed" && envPolicy === "owner_only") {
    return "owner_only";
  }
  return settings.registrationPolicy;
}

export function isOwnerEmail(env: Env, email: string): boolean {
  const owner = env.OWNER_BOOTSTRAP_EMAIL ? normalizeEmail(env.OWNER_BOOTSTRAP_EMAIL) : "";
  if (!owner) return false;
  return normalizeEmail(email) === owner;
}

export async function hasExistingAdmin(db: DrizzleD1Database<typeof schema>): Promise<boolean> {
  const [admin] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(inArray(userTable.role, ["admin", "superadmin"]))
    .limit(1);
  return Boolean(admin);
}

export async function isOwnerBootstrapAvailable(
  env: Env,
  db: DrizzleD1Database<typeof schema>,
): Promise<boolean> {
  if (!env.OWNER_BOOTSTRAP_EMAIL?.trim()) return false;
  return !(await hasExistingAdmin(db));
}

export async function getOwnerBootstrapState(
  env: Env,
  db: DrizzleD1Database<typeof schema>,
): Promise<{ ownerBootstrapAvailable: boolean; ownerVerificationPending: boolean }> {
  const admins = await db
    .select({ id: userTable.id, emailVerified: userTable.emailVerified })
    .from(userTable)
    .where(inArray(userTable.role, ["admin", "superadmin"]));
  const hasAdmin = admins.length > 0;
  const hasVerifiedAdmin = admins.some((a) => Boolean(a.emailVerified));
  return {
    ownerBootstrapAvailable: Boolean(env.OWNER_BOOTSTRAP_EMAIL?.trim()) && !hasAdmin,
    ownerVerificationPending: hasAdmin && !hasVerifiedAdmin,
  };
}

export function getApprovedEmails(env: Env): Set<string> {
  const set = new Set<string>();
  if (env.OWNER_BOOTSTRAP_EMAIL) {
    set.add(normalizeEmail(env.OWNER_BOOTSTRAP_EMAIL));
  }
  if (env.APPROVED_EMAILS) {
    for (const part of env.APPROVED_EMAILS.split(",")) {
      const normalized = normalizeEmail(part);
      if (normalized) set.add(normalized);
    }
  }
  return set;
}

export interface RegistrationCheckResult {
  allowed: boolean;
  role: "superadmin" | "admin" | "user";
  reason?: string;
  invitationId?: string;
}

export async function evaluateRegistration(
  env: Env,
  db: DrizzleD1Database<typeof schema>,
  rawEmail: string,
  inviteToken?: string | null,
): Promise<RegistrationCheckResult> {
  const email = normalizeEmail(rawEmail);
  const policy = await resolveEffectiveRegistrationPolicy(env, db);

  // One-time owner bootstrap: only permitted when no admin/superadmin exists yet.
  if (isOwnerEmail(env, email)) {
    const adminExists = await hasExistingAdmin(db);
    if (!adminExists) {
      return { allowed: true, role: "superadmin" };
    }
    if (policy === "owner_only" || policy === "closed") {
      return {
        allowed: false,
        role: "user",
        reason: "Owner bootstrap is already complete. Registration is closed.",
      };
    }
  }

  if (policy === "owner_only" || policy === "closed") {
    return {
      allowed: false,
      role: "user",
      reason: "Registration is currently closed.",
    };
  }

  if (policy === "allowlist") {
    const approved = getApprovedEmails(env);
    if (approved.has(email)) {
      return { allowed: true, role: "user" };
    }
    return {
      allowed: false,
      role: "user",
      reason: "This email address is not on the approved registration list.",
    };
  }

  if (policy === "invite_only") {
    if (!inviteToken) {
      return {
        allowed: false,
        role: "user",
        reason: "An invitation is required to register.",
      };
    }
    const tokenHash = await sha256Hex(inviteToken.trim());
    const now = new Date();
    const [inv] = await db
      .select()
      .from(invitation)
      .where(
        and(
          eq(invitation.tokenHash, tokenHash),
          eq(invitation.email, email),
          isNull(invitation.usedAt),
          gt(invitation.expiresAt, now),
        ),
      )
      .limit(1);

    if (!inv) {
      return {
        allowed: false,
        role: "user",
        reason: "Invalid, expired, or already used invitation.",
      };
    }

    return {
      allowed: true,
      role: inv.role === "superadmin" ? "superadmin" : inv.role === "admin" ? "admin" : "user",
      invitationId: inv.id,
    };
  }

  // policy === "public"
  return { allowed: true, role: "user" };
}

export async function consumeInvitation(
  db: DrizzleD1Database<typeof schema>,
  invitationId: string,
): Promise<boolean> {
  const now = new Date();
  const updated = await db
    .update(invitation)
    .set({ usedAt: now })
    .where(and(eq(invitation.id, invitationId), isNull(invitation.usedAt)))
    .returning({ id: invitation.id });
  return updated.length === 1;
}
