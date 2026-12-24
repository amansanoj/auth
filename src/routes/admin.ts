import { and, desc, eq, gt, isNull, like, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import * as schema from "../db/schema";
import {
  account,
  invitation,
  oauthAccessToken,
  oauthClient,
  oauthClientResource,
  oauthConsent,
  oauthRefreshToken,
  oauthResource,
  passkey as passkeyTable,
  session as sessionTable,
  twoFactor as twoFactorTable,
  user as userTable,
} from "../db/schema";
import type { Env } from "../env";
import { logAuditEvent, queryAuditLogs } from "../lib/audit";
import { DEFAULT_SCOPES, createRuntimeAuth } from "../lib/auth";
import { extractOwnedAvatarKey } from "../lib/avatar";
import { canDeliverEmail } from "../lib/email";
import { oauthList } from "../lib/oauth-list";
import {
  getPlatformSettings,
  loadActiveResourceScopes,
  platformSettingsPatchSchema,
  updatePlatformSettings,
} from "../lib/platform-settings";
import {
  type Role,
  canAssignRole,
  canManageUser,
  isAdminRole,
  isLastActiveSuperadmin,
  isSuperadminRole,
  normalizeRole,
} from "../lib/rbac";
import { isRecentlyAuthenticated } from "../lib/reauth";
import { resolveEffectiveRegistrationPolicy } from "../lib/registration-policy";
import {
  normalizeEmail,
  sha256Hex,
  validateExternalMetadataUrl,
  validateOAuthRedirectUri,
  validatePasswordPolicy,
  validateResourceUri,
  validateScopeName,
  verifySameOriginCsrf,
} from "../lib/security";
import { listSecurityEvents, logSecurityEvent } from "../lib/security-events";

export const adminRoutes = new Hono<{ Bindings: Env }>();

adminRoutes.use("*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const baseOrigin = new URL(c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com").origin;
    const csrf = verifySameOriginCsrf(c.req.raw, baseOrigin);
    if (!csrf.valid) {
      return c.json({ error: csrf.reason ?? "Cross-origin request rejected." }, 403);
    }
  }
  return next();
});

async function requireAdmin(
  env: Env,
  request: Request,
  options: { requireReauth?: boolean; superadminOnly?: boolean } = {},
) {
  const auth = await createRuntimeAuth(env, request);
  const data = await auth.api.getSession({ headers: request.headers });
  if (!data?.user || !data?.session) {
    return { error: "Unauthorized", status: 401 as const };
  }
  const role = normalizeRole((data.user as { role?: unknown }).role);
  if (!isAdminRole(role)) {
    return { error: "Forbidden", status: 403 as const };
  }
  if (options.superadminOnly && !isSuperadminRole(role)) {
    return { error: "Superadmin privilege required.", status: 403 as const };
  }
  if (options.requireReauth) {
    const db = drizzle(env.DB, { schema });
    const settings = await getPlatformSettings(db, env);
    if (!isRecentlyAuthenticated(data.session, settings.reauthWindowSeconds)) {
      return {
        error: "Recent authentication required for administrative changes.",
        code: "REAUTH_REQUIRED",
        status: 403 as const,
      };
    }
  }
  return { auth, user: data.user, role, session: data.session };
}

function actorFrom(
  ctx: { user: { id: string; email: string }; role: Role },
  c: { req: { header: (name: string) => string | undefined } },
) {
  return {
    actorId: ctx.user.id,
    actorEmail: ctx.user.email,
    actorRole: ctx.role,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  };
}

const createClientSchema = z.object({
  name: z.string().min(1).max(80),
  uri: z.string().url().optional(),
  icon: z.string().url().optional(),
  clientType: z.enum(["public", "confidential"]).default("confidential"),
  redirectUris: z.array(z.string().min(1)).min(1).max(20),
  postLogoutRedirectUris: z.array(z.string().min(1)).max(10).optional(),
  scopes: z.array(z.string().min(1)).min(1).default(["openid", "profile", "email"]),
  resources: z.array(z.string().min(1)).optional(),
  skipConsent: z.boolean().default(false),
});

const updateClientSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  uri: z.string().url().nullable().optional(),
  redirectUris: z.array(z.string().min(1)).min(1).max(20).optional(),
  scopes: z.array(z.string().min(1)).min(1).optional(),
  resources: z.array(z.string().min(1)).optional(),
  disabled: z.boolean().optional(),
  skipConsent: z.boolean().optional(),
});

const createResourceSchema = z.object({
  identifier: z.string().url(),
  name: z.string().min(1).max(80),
  allowedScopes: z.array(z.string().min(1)).min(1),
  accessTokenTtl: z.number().int().min(60).max(3600).default(900),
  clientIds: z.array(z.string().min(1)).optional(),
});

const updateResourceSchema = z.object({
  identifier: z.string().url().optional(),
  name: z.string().min(1).max(80).optional(),
  allowedScopes: z.array(z.string().min(1)).min(1).optional(),
  accessTokenTtl: z.number().int().min(60).max(3600).optional(),
  disabled: z.boolean().optional(),
  clientIds: z.array(z.string().min(1)).optional(),
});

const createInviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["user", "admin", "superadmin"]).default("user"),
  expiresInHours: z.number().int().min(1).max(168).default(48),
});

const createUserSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(12).max(128),
  role: z.enum(["user", "admin", "superadmin"]).default("user"),
});

const updateUserSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  role: z.enum(["user", "admin", "superadmin"]).optional(),
});

const suspendUserSchema = z.object({
  reason: z.string().max(240).optional(),
});

function generateSecretToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

adminRoutes.get("/policy", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const [registrationPolicy, activeScopes] = await Promise.all([
    resolveEffectiveRegistrationPolicy(c.env, db),
    loadActiveResourceScopes(db),
  ]);

  return c.json({
    registrationPolicy,
    issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
    supportedScopes: activeScopes.length > 4 ? activeScopes : [...DEFAULT_SCOPES],
  });
});

adminRoutes.get("/overview", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const now = new Date();
  const [
    usersCount,
    activeSessionsCount,
    clientsCount,
    resourcesCount,
    pendingInvitesCount,
    recentAudit,
    settings,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(userTable),
    db
      .select({ count: sql<number>`count(*)` })
      .from(sessionTable)
      .where(gt(sessionTable.expiresAt, now)),
    db.select({ count: sql<number>`count(*)` }).from(oauthClient),
    db.select({ count: sql<number>`count(*)` }).from(oauthResource),
    db
      .select({ count: sql<number>`count(*)` })
      .from(invitation)
      .where(and(isNull(invitation.usedAt), gt(invitation.expiresAt, now))),
    queryAuditLogs(db, { limit: 6, offset: 0 }),
    getPlatformSettings(db, c.env),
  ]);

  return c.json({
    counts: {
      users: Number(usersCount[0]?.count ?? 0),
      activeSessions: Number(activeSessionsCount[0]?.count ?? 0),
      clients: Number(clientsCount[0]?.count ?? 0),
      resources: Number(resourcesCount[0]?.count ?? 0),
      pendingInvitations: Number(pendingInvitesCount[0]?.count ?? 0),
    },
    settings,
    status: {
      emailConfigured: canDeliverEmail(c.env),
      avatarStorageConfigured: Boolean(c.env.AVATARS),
      environment: c.env.ENVIRONMENT ?? "production",
    },
    recentAudit,
  });
});

// ---------------------------------------------------------------------------
// User Management
// ---------------------------------------------------------------------------

adminRoutes.get("/users", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const q = c.req.query("q")?.trim() ?? "";
  const roleFilter = c.req.query("role")?.trim() ?? "";
  const statusFilter = c.req.query("status")?.trim() ?? "";
  const sort = c.req.query("sort")?.trim() ?? "createdAt";
  const limit = Math.min(Math.max(Number(c.req.query("limit") ?? "25"), 1), 100);
  const offset = Math.max(Number(c.req.query("offset") ?? "0"), 0);

  const conditions = [];
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(or(like(userTable.name, pattern), like(userTable.email, pattern)));
  }
  if (roleFilter === "user" || roleFilter === "admin" || roleFilter === "superadmin") {
    conditions.push(eq(userTable.role, roleFilter));
  }
  if (statusFilter === "suspended") {
    conditions.push(eq(userTable.banned, true));
  } else if (statusFilter === "active") {
    conditions.push(or(eq(userTable.banned, false), isNull(userTable.banned)));
  } else if (statusFilter === "unverified") {
    conditions.push(eq(userTable.emailVerified, false));
  }

  const orderCol =
    sort === "name"
      ? userTable.name
      : sort === "email"
        ? userTable.email
        : desc(userTable.createdAt);

  const db = drizzle(c.env.DB, { schema });
  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: userTable.id,
        name: userTable.name,
        email: userTable.email,
        emailVerified: userTable.emailVerified,
        image: userTable.image,
        role: userTable.role,
        twoFactorEnabled: userTable.twoFactorEnabled,
        banned: userTable.banned,
        banReason: userTable.banReason,
        createdAt: userTable.createdAt,
        updatedAt: userTable.updatedAt,
      })
      .from(userTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(orderCol)
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)` })
      .from(userTable)
      .where(conditions.length ? and(...conditions) : undefined),
  ]);

  return c.json({
    users: rows,
    total: Number(totalRows[0]?.count ?? 0),
    limit,
    offset,
  });
});

adminRoutes.post("/users", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createUserSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid user details", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  if (!canAssignRole(ctx.role, input.role)) {
    return c.json({ error: "Insufficient privilege to assign this role." }, 403);
  }
  const pwCheck = validatePasswordPolicy(input.password);
  if (!pwCheck.valid) {
    return c.json({ error: pwCheck.reason }, 400);
  }

  const normalized = normalizeEmail(input.email);
  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, normalized))
    .limit(1);
  if (existing) {
    return c.json({ error: "An account with this email already exists." }, 409);
  }

  const adminAuth = await createRuntimeAuth(c.env, undefined, undefined, {
    skipRegistrationPolicy: true,
  });
  const created = await adminAuth.api.createUser({
    body: {
      name: input.name.trim(),
      email: normalized,
      password: input.password,
      role: input.role === "superadmin" ? "admin" : input.role,
    },
  });

  if (input.role === "superadmin") {
    await db
      .update(userTable)
      .set({ role: "superadmin", updatedAt: new Date() })
      .where(eq(userTable.id, created.user.id));
    created.user.role = "superadmin";
  }

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.created",
    targetType: "user",
    targetId: created.user.id,
    targetLabel: normalized,
    metadata: { role: input.role },
  });

  return c.json({ user: created.user }, 201);
});

adminRoutes.get("/users/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [userRow] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      emailVerified: userTable.emailVerified,
      image: userTable.image,
      role: userTable.role,
      twoFactorEnabled: userTable.twoFactorEnabled,
      banned: userTable.banned,
      banReason: userTable.banReason,
      banExpires: userTable.banExpires,
      createdAt: userTable.createdAt,
      updatedAt: userTable.updatedAt,
    })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);

  if (!userRow) return c.json({ error: "User not found" }, 404);

  const [accounts, passkeys, sessions, consents, events] = await Promise.all([
    db
      .select({ providerId: account.providerId, password: account.password })
      .from(account)
      .where(eq(account.userId, id)),
    db
      .select({
        id: passkeyTable.id,
        name: passkeyTable.name,
        deviceType: passkeyTable.deviceType,
        backedUp: passkeyTable.backedUp,
        createdAt: passkeyTable.createdAt,
      })
      .from(passkeyTable)
      .where(eq(passkeyTable.userId, id)),
    db
      .select({
        id: sessionTable.id,
        createdAt: sessionTable.createdAt,
        expiresAt: sessionTable.expiresAt,
        ipAddress: sessionTable.ipAddress,
        userAgent: sessionTable.userAgent,
      })
      .from(sessionTable)
      .where(and(eq(sessionTable.userId, id), gt(sessionTable.expiresAt, new Date())))
      .orderBy(desc(sessionTable.createdAt)),
    db
      .select({
        id: oauthConsent.id,
        clientId: oauthConsent.clientId,
        scopes: oauthConsent.scopes,
        resources: oauthConsent.resources,
        createdAt: oauthConsent.createdAt,
        clientName: oauthClient.name,
      })
      .from(oauthConsent)
      .leftJoin(oauthClient, eq(oauthConsent.clientId, oauthClient.clientId))
      .where(eq(oauthConsent.userId, id)),
    listSecurityEvents(db, id, 25, 0),
  ]);

  const hasPassword = accounts.some((a) => a.providerId === "credential" && Boolean(a.password));

  return c.json({
    user: userRow,
    methods: {
      hasPassword,
      passkeys,
      twoFactorEnabled: Boolean(userRow.twoFactorEnabled),
    },
    sessions,
    grants: consents.map((g) => ({
      ...g,
      scopes: oauthList(g.scopes),
      resources: oauthList(g.resources),
    })),
    events,
  });
});

adminRoutes.patch("/users/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid update payload", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);

  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Only a superadmin can modify this account." }, 403);
  }
  if (input.role !== undefined) {
    if (!canAssignRole(ctx.role, input.role)) {
      return c.json({ error: "Insufficient privilege to assign this role." }, 403);
    }
    if (
      target.role === "superadmin" &&
      input.role !== "superadmin" &&
      (await isLastActiveSuperadmin(db, id))
    ) {
      return c.json({ error: "Cannot demote the final active superadmin." }, 400);
    }
  }

  const now = new Date();
  await db
    .update(userTable)
    .set({
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      updatedAt: now,
    })
    .where(eq(userTable.id, id));

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action:
      input.role !== undefined && input.role !== target.role ? "user.role_changed" : "user.updated",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
    metadata: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.role !== undefined ? { fromRole: target.role, toRole: input.role } : {}),
    },
  });

  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/suspend", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const parsed = suspendUserSchema.safeParse(await c.req.json().catch(() => ({})));
  const reason = parsed.success
    ? parsed.data.reason?.trim() || "Suspended by administrator"
    : "Suspended by administrator";

  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);

  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Only a superadmin can suspend this account." }, 403);
  }
  if (id === ctx.user.id) {
    return c.json({ error: "You cannot suspend your own account." }, 400);
  }
  if (await isLastActiveSuperadmin(db, id)) {
    return c.json({ error: "Cannot suspend the final active superadmin." }, 400);
  }

  await db
    .update(userTable)
    .set({ banned: true, banReason: reason, updatedAt: new Date() })
    .where(eq(userTable.id, id));
  await db.delete(sessionTable).where(eq(sessionTable.userId, id));

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.suspended",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
    metadata: { reason },
  });

  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/restore", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);

  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Only a superadmin can restore this account." }, 403);
  }

  await db
    .update(userTable)
    .set({ banned: false, banReason: null, banExpires: null, updatedAt: new Date() })
    .where(eq(userTable.id, id));

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.restored",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });

  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/revoke-sessions", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  await db.delete(sessionTable).where(eq(sessionTable.userId, id));
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.sessions_revoked",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.delete("/users/:id/sessions/:sessionId", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const sessionId = c.req.param("sessionId");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  await db
    .delete(sessionTable)
    .where(and(eq(sessionTable.id, sessionId), eq(sessionTable.userId, id)));
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.session_revoked",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
    metadata: { sessionId },
  });
  return c.json({ ok: true });
});

adminRoutes.delete("/users/:id/grants/:clientId", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const now = new Date();
  await Promise.all([
    db
      .delete(oauthConsent)
      .where(and(eq(oauthConsent.userId, id), eq(oauthConsent.clientId, clientId))),
    db
      .update(oauthRefreshToken)
      .set({ revoked: now })
      .where(and(eq(oauthRefreshToken.userId, id), eq(oauthRefreshToken.clientId, clientId))),
    db
      .update(oauthAccessToken)
      .set({ revoked: now })
      .where(and(eq(oauthAccessToken.userId, id), eq(oauthAccessToken.clientId, clientId))),
  ]);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.grant_revoked",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
    metadata: { clientId },
  });
  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/reset-mfa", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  await Promise.all([
    db.delete(twoFactorTable).where(eq(twoFactorTable.userId, id)),
    db
      .update(userTable)
      .set({ twoFactorEnabled: false, updatedAt: new Date() })
      .where(eq(userTable.id, id)),
  ]);

  await logSecurityEvent(db, {
    userId: id,
    eventType: "mfa_disabled",
    description: "Authenticator MFA reset by administrator",
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.mfa_reset",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/revoke-passkeys", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const accounts = await db
    .select({ providerId: account.providerId, password: account.password })
    .from(account)
    .where(eq(account.userId, id));
  const hasPassword = accounts.some((a) => a.providerId === "credential" && Boolean(a.password));
  if (!hasPassword) {
    return c.json({ error: "Cannot revoke all passkeys when no password is configured." }, 400);
  }

  await db.delete(passkeyTable).where(eq(passkeyTable.userId, id));
  await logSecurityEvent(db, {
    userId: id,
    eventType: "passkey_removed",
    description: "All passkeys revoked by administrator",
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.passkeys_revoked",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.delete("/users/:id/avatar", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({
      id: userTable.id,
      email: userTable.email,
      role: userTable.role,
      image: userTable.image,
    })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const key = extractOwnedAvatarKey(target.image, id, baseURL);
  await db
    .update(userTable)
    .set({ image: null, updatedAt: new Date() })
    .where(eq(userTable.id, id));
  if (key && c.env.AVATARS) {
    await c.env.AVATARS.delete(key).catch(() => {});
  }

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.avatar_removed",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/send-verification", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  if (!canDeliverEmail(c.env)) {
    return c.json({ error: "Email delivery is not configured." }, 503);
  }
  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  await ctx.auth.api.sendVerificationEmail({
    body: {
      email: target.email,
      callbackURL: `${baseURL}/verify-email?continue=1`,
    },
  });

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.verification_sent",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.post("/users/:id/send-password-reset", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  if (!canDeliverEmail(c.env)) {
    return c.json({ error: "Email delivery is not configured." }, 503);
  }
  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({ id: userTable.id, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  await ctx.auth.api.requestPasswordReset({
    body: {
      email: target.email,
      redirectTo: `${baseURL}/reset-password`,
    },
  });

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.password_reset_sent",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

adminRoutes.get("/users/:id/export", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [userRow] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      emailVerified: userTable.emailVerified,
      image: userTable.image,
      role: userTable.role,
      twoFactorEnabled: userTable.twoFactorEnabled,
      banned: userTable.banned,
      createdAt: userTable.createdAt,
      updatedAt: userTable.updatedAt,
    })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);
  if (!userRow) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, userRow.role)) {
    return c.json({ error: "Insufficient privilege." }, 403);
  }

  const [passkeys, consents, events] = await Promise.all([
    db
      .select({
        id: passkeyTable.id,
        name: passkeyTable.name,
        deviceType: passkeyTable.deviceType,
        backedUp: passkeyTable.backedUp,
        createdAt: passkeyTable.createdAt,
      })
      .from(passkeyTable)
      .where(eq(passkeyTable.userId, id)),
    db
      .select({
        clientId: oauthConsent.clientId,
        scopes: oauthConsent.scopes,
        resources: oauthConsent.resources,
        createdAt: oauthConsent.createdAt,
      })
      .from(oauthConsent)
      .where(eq(oauthConsent.userId, id)),
    listSecurityEvents(db, id, 100, 0),
  ]);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.exported",
    targetType: "user",
    targetId: id,
    targetLabel: userRow.email,
  });

  c.header("Content-Disposition", `attachment; filename="auth-user-${id}.json"`);
  return c.json({
    exportedAt: new Date().toISOString(),
    issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
    user: userRow,
    passkeys,
    connectedApplications: consents,
    securityActivity: events,
  });
});

adminRoutes.delete("/users/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  if (id === ctx.user.id) {
    return c.json({ error: "Use your Profile page to delete your own account." }, 400);
  }

  const db = drizzle(c.env.DB, { schema });
  const [target] = await db
    .select({
      id: userTable.id,
      email: userTable.email,
      role: userTable.role,
      image: userTable.image,
    })
    .from(userTable)
    .where(eq(userTable.id, id))
    .limit(1);

  if (!target) return c.json({ error: "User not found" }, 404);
  if (!canManageUser(ctx.role, target.role)) {
    return c.json({ error: "Only a superadmin can delete this account." }, 403);
  }
  if (await isLastActiveSuperadmin(db, id)) {
    return c.json({ error: "Cannot delete the final active superadmin." }, 400);
  }

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const avatarKey = extractOwnedAvatarKey(target.image, id, baseURL);

  await db.delete(userTable).where(eq(userTable.id, id));
  if (avatarKey && c.env.AVATARS) {
    await c.env.AVATARS.delete(avatarKey).catch(() => {});
  }

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "user.deleted",
    targetType: "user",
    targetId: id,
    targetLabel: target.email,
  });
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// OAuth Clients
// ---------------------------------------------------------------------------

adminRoutes.get("/clients", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const clients = await db
    .select({
      id: oauthClient.id,
      clientId: oauthClient.clientId,
      name: oauthClient.name,
      uri: oauthClient.uri,
      icon: oauthClient.icon,
      disabled: oauthClient.disabled,
      skipConsent: oauthClient.skipConsent,
      scopes: oauthClient.scopes,
      redirectUris: oauthClient.redirectUris,
      postLogoutRedirectUris: oauthClient.postLogoutRedirectUris,
      tokenEndpointAuthMethod: oauthClient.tokenEndpointAuthMethod,
      applicationType: oauthClient.applicationType,
      grantTypes: oauthClient.grantTypes,
      requirePKCE: oauthClient.requirePKCE,
      createdAt: oauthClient.createdAt,
      updatedAt: oauthClient.updatedAt,
    })
    .from(oauthClient)
    .orderBy(desc(oauthClient.createdAt));

  const links = await db.select().from(oauthClientResource);
  const resourcesByClient = new Map<string, string[]>();
  for (const link of links) {
    const arr = resourcesByClient.get(link.clientId) ?? [];
    arr.push(link.resourceId);
    resourcesByClient.set(link.clientId, arr);
  }

  return c.json({
    clients: clients.map((client) => ({
      ...client,
      redirectUris: oauthList(client.redirectUris),
      scopes: oauthList(client.scopes),
      resources: resourcesByClient.get(client.clientId) ?? [],
    })),
  });
});

adminRoutes.post("/clients", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createClientSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid client configuration", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;

  for (const scope of input.scopes) {
    if (!validateScopeName(scope)) {
      return c.json({ error: `Invalid scope name: ${scope}` }, 400);
    }
  }
  for (const resUri of input.resources ?? []) {
    const check = validateResourceUri(resUri);
    if (!check.valid) return c.json({ error: `Invalid resource URI: ${check.reason}` }, 400);
  }
  for (const uri of input.redirectUris) {
    const check = validateOAuthRedirectUri(uri);
    if (!check.valid) return c.json({ error: check.reason }, 400);
  }
  for (const uri of input.postLogoutRedirectUris ?? []) {
    const check = validateOAuthRedirectUri(uri);
    if (!check.valid) return c.json({ error: check.reason }, 400);
  }
  if (input.uri) {
    const check = validateExternalMetadataUrl(input.uri);
    if (!check.valid && !input.uri.startsWith("http://localhost")) {
      return c.json({ error: `Invalid application URI: ${check.reason}` }, 400);
    }
  }
  if (input.icon) {
    const check = validateExternalMetadataUrl(input.icon);
    if (!check.valid) return c.json({ error: `Invalid icon URI: ${check.reason}` }, 400);
  }

  const db = drizzle(c.env.DB, { schema });
  const isConfidential = input.clientType === "confidential";
  const created = await ctx.auth.api.adminCreateOAuthClient({
    headers: c.req.raw.headers,
    body: {
      client_name: input.name,
      client_uri: input.uri,
      logo_uri: input.icon,
      redirect_uris: input.redirectUris,
      post_logout_redirect_uris: input.postLogoutRedirectUris,
      scope: input.scopes.join(" "),
      token_endpoint_auth_method: isConfidential ? "client_secret_basic" : "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      require_pkce: true,
      skip_consent: input.skipConsent,
      enable_end_session: true,
    },
  });

  const clientId = created.client_id;
  const plainSecret = created.client_secret ?? null;
  const now = new Date();

  try {
    for (const resourceId of input.resources ?? []) {
      await db.insert(oauthClientResource).values({
        id: crypto.randomUUID(),
        clientId,
        resourceId,
        createdAt: now,
      });
    }
  } catch {
    await db
      .delete(oauthClient)
      .where(eq(oauthClient.clientId, clientId))
      .catch(() => {});
    return c.json(
      {
        error: "Unable to link resources. Check that each resource is registered.",
      },
      400,
    );
  }

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "admin_client_created",
    description: `Registered OAuth client ${input.name}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId, clientType: input.clientType },
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "client.created",
    targetType: "oauth_client",
    targetId: clientId,
    targetLabel: input.name,
    metadata: {
      clientType: input.clientType,
      scopes: input.scopes,
      resources: input.resources ?? [],
    },
  });

  return c.json(
    {
      client: {
        clientId,
        name: input.name,
        clientType: input.clientType,
        redirectUris: input.redirectUris,
        scopes: input.scopes,
        resources: input.resources ?? [],
      },
      // Returned once upon creation; never retrievable again.
      clientSecret: plainSecret,
    },
    201,
  );
});

adminRoutes.patch("/clients/:clientId", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const parsed = updateClientSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid update payload", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;

  if (input.redirectUris) {
    for (const uri of input.redirectUris) {
      const check = validateOAuthRedirectUri(uri);
      if (!check.valid) return c.json({ error: check.reason }, 400);
    }
  }
  if (input.uri) {
    const check = validateExternalMetadataUrl(input.uri);
    if (!check.valid && !input.uri.startsWith("http://localhost")) {
      return c.json({ error: `Invalid application URI: ${check.reason}` }, 400);
    }
  }
  if (input.scopes) {
    for (const scope of input.scopes) {
      if (!validateScopeName(scope)) {
        return c.json({ error: `Invalid scope name: ${scope}` }, 400);
      }
    }
  }
  if (input.resources) {
    for (const resUri of input.resources) {
      const check = validateResourceUri(resUri);
      if (!check.valid) return c.json({ error: `Invalid resource URI: ${check.reason}` }, 400);
    }
  }

  const db = drizzle(c.env.DB, { schema });
  const now = new Date();
  const updated = await db
    .update(oauthClient)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.uri !== undefined ? { uri: input.uri } : {}),
      ...(input.redirectUris !== undefined ? { redirectUris: input.redirectUris } : {}),
      ...(input.scopes !== undefined ? { scopes: input.scopes } : {}),
      ...(input.disabled !== undefined ? { disabled: input.disabled } : {}),
      ...(input.skipConsent !== undefined ? { skipConsent: input.skipConsent } : {}),
      updatedAt: now,
    })
    .where(eq(oauthClient.clientId, clientId))
    .returning({ clientId: oauthClient.clientId, name: oauthClient.name });

  if (updated.length === 0) {
    return c.json({ error: "Client not found" }, 404);
  }

  if (input.resources !== undefined) {
    await db.delete(oauthClientResource).where(eq(oauthClientResource.clientId, clientId));
    for (const resourceId of input.resources) {
      await db.insert(oauthClientResource).values({
        id: crypto.randomUUID(),
        clientId,
        resourceId,
        createdAt: now,
      });
    }
  }

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "admin_client_updated",
    description: `Updated OAuth client ${updated[0].name ?? clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "client.updated",
    targetType: "oauth_client",
    targetId: clientId,
    targetLabel: updated[0].name ?? clientId,
    metadata: { disabled: input.disabled },
  });

  return c.json({ ok: true });
});

adminRoutes.post("/clients/:clientId/rotate-secret", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db
    .select({
      clientId: oauthClient.clientId,
      name: oauthClient.name,
      tokenEndpointAuthMethod: oauthClient.tokenEndpointAuthMethod,
    })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .limit(1);

  if (!existing) return c.json({ error: "Client not found" }, 404);
  if (existing.tokenEndpointAuthMethod === "none") {
    return c.json({ error: "Public clients do not have a client secret." }, 400);
  }

  const rotated = await ctx.auth.api.rotateClientSecret({
    headers: c.req.raw.headers,
    body: { client_id: clientId },
  });

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "admin_client_secret_rotated",
    description: `Rotated client secret for ${existing.name ?? clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "client.secret_rotated",
    targetType: "oauth_client",
    targetId: clientId,
    targetLabel: existing.name ?? clientId,
  });

  return c.json({ clientId, clientSecret: rotated.client_secret ?? null });
});

adminRoutes.post("/clients/:clientId/revoke-grants", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db
    .select({ clientId: oauthClient.clientId, name: oauthClient.name })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .limit(1);
  if (!existing) return c.json({ error: "Client not found" }, 404);

  const now = new Date();
  await Promise.all([
    db.delete(oauthConsent).where(eq(oauthConsent.clientId, clientId)),
    db
      .update(oauthRefreshToken)
      .set({ revoked: now })
      .where(eq(oauthRefreshToken.clientId, clientId)),
    db
      .update(oauthAccessToken)
      .set({ revoked: now })
      .where(eq(oauthAccessToken.clientId, clientId)),
  ]);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "client.grants_revoked",
    targetType: "oauth_client",
    targetId: clientId,
    targetLabel: existing.name ?? clientId,
  });
  return c.json({ ok: true });
});

adminRoutes.delete("/clients/:clientId", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .returning({ clientId: oauthClient.clientId, name: oauthClient.name });

  if (deleted.length === 0) return c.json({ error: "Client not found" }, 404);

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "admin_client_deleted",
    description: `Deleted OAuth client ${deleted[0].name ?? clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });
  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "client.deleted",
    targetType: "oauth_client",
    targetId: clientId,
    targetLabel: deleted[0].name ?? clientId,
  });

  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Protected Resources & MCP Servers
// ---------------------------------------------------------------------------

adminRoutes.get("/resources", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const [resources, links] = await Promise.all([
    db.select().from(oauthResource).orderBy(desc(oauthResource.createdAt)),
    db.select().from(oauthClientResource),
  ]);

  const clientsByResource = new Map<string, string[]>();
  for (const link of links) {
    const arr = clientsByResource.get(link.resourceId) ?? [];
    arr.push(link.clientId);
    clientsByResource.set(link.resourceId, arr);
  }

  return c.json({
    resources: resources.map((r) => ({
      ...r,
      allowedScopes: oauthList(r.allowedScopes),
      clientIds: clientsByResource.get(r.identifier) ?? [],
    })),
  });
});

adminRoutes.post("/resources", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createResourceSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid resource payload", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  const uriCheck = validateResourceUri(input.identifier);
  if (!uriCheck.valid) {
    return c.json({ error: uriCheck.reason ?? "Invalid resource identifier" }, 400);
  }
  for (const scope of input.allowedScopes) {
    if (!validateScopeName(scope) || scope.includes("*")) {
      return c.json({ error: `Invalid scope name: ${scope}` }, 400);
    }
  }

  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db
    .select({ id: oauthResource.id })
    .from(oauthResource)
    .where(eq(oauthResource.identifier, input.identifier))
    .limit(1);
  if (existing) {
    return c.json({ error: "A protected resource with this identifier already exists." }, 409);
  }

  const now = new Date();
  const id = crypto.randomUUID();
  await db.insert(oauthResource).values({
    id,
    identifier: input.identifier,
    name: input.name.trim(),
    allowedScopes: input.allowedScopes,
    accessTokenTtl: input.accessTokenTtl,
    disabled: false,
    createdAt: now,
    updatedAt: now,
  });

  if (input.clientIds?.length) {
    for (const clientId of input.clientIds) {
      await db.insert(oauthClientResource).values({
        id: crypto.randomUUID(),
        clientId,
        resourceId: input.identifier,
        createdAt: now,
      });
    }
  }

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "resource.created",
    targetType: "oauth_resource",
    targetId: id,
    targetLabel: input.name.trim(),
    metadata: { identifier: input.identifier, allowedScopes: input.allowedScopes },
  });

  return c.json({ resource: { id, ...input } }, 201);
});

adminRoutes.patch("/resources/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const parsed = updateResourceSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json(
      { error: "Invalid resource update payload", details: parsed.error.flatten() },
      400,
    );
  }
  const input = parsed.data;
  if (input.identifier !== undefined) {
    const uriCheck = validateResourceUri(input.identifier);
    if (!uriCheck.valid) {
      return c.json({ error: uriCheck.reason ?? "Invalid resource identifier" }, 400);
    }
  }
  if (input.allowedScopes !== undefined) {
    for (const scope of input.allowedScopes) {
      if (!validateScopeName(scope) || scope.includes("*")) {
        return c.json({ error: `Invalid scope name: ${scope}` }, 400);
      }
    }
  }

  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db.select().from(oauthResource).where(eq(oauthResource.id, id)).limit(1);
  if (!existing) return c.json({ error: "Resource not found" }, 404);

  const now = new Date();
  const nextIdentifier = input.identifier ?? existing.identifier;

  await db
    .update(oauthResource)
    .set({
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.identifier !== undefined ? { identifier: input.identifier } : {}),
      ...(input.allowedScopes !== undefined ? { allowedScopes: input.allowedScopes } : {}),
      ...(input.accessTokenTtl !== undefined ? { accessTokenTtl: input.accessTokenTtl } : {}),
      ...(input.disabled !== undefined ? { disabled: input.disabled } : {}),
      updatedAt: now,
    })
    .where(eq(oauthResource.id, id));

  if (input.clientIds !== undefined) {
    await db.delete(oauthClientResource).where(eq(oauthClientResource.resourceId, nextIdentifier));
    for (const clientId of input.clientIds) {
      await db.insert(oauthClientResource).values({
        id: crypto.randomUUID(),
        clientId,
        resourceId: nextIdentifier,
        createdAt: now,
      });
    }
  }

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "resource.updated",
    targetType: "oauth_resource",
    targetId: id,
    targetLabel: input.name?.trim() ?? existing.name,
    metadata: {
      identifier: nextIdentifier,
      disabled: input.disabled,
    },
  });

  return c.json({ ok: true });
});

adminRoutes.delete("/resources/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db.delete(oauthResource).where(eq(oauthResource.id, id)).returning({
    id: oauthResource.id,
    name: oauthResource.name,
    identifier: oauthResource.identifier,
  });

  if (deleted.length === 0) return c.json({ error: "Resource not found" }, 404);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "resource.deleted",
    targetType: "oauth_resource",
    targetId: id,
    targetLabel: deleted[0].name,
    metadata: { identifier: deleted[0].identifier },
  });
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

adminRoutes.get("/invitations", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const rows = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      usedAt: invitation.usedAt,
      createdAt: invitation.createdAt,
    })
    .from(invitation)
    .orderBy(desc(invitation.createdAt));

  return c.json({ invitations: rows });
});

adminRoutes.post("/invitations", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createInviteSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid invitation payload" }, 400);
  }
  const input = parsed.data;
  if (!canAssignRole(ctx.role, input.role)) {
    return c.json({ error: "Only a superadmin can invite privileged roles." }, 403);
  }

  const token = generateSecretToken(24);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.expiresInHours * 3600 * 1000);
  const normalized = normalizeEmail(input.email);
  const db = drizzle(c.env.DB, { schema });

  const id = crypto.randomUUID();
  await db.insert(invitation).values({
    id,
    email: normalized,
    tokenHash,
    role: input.role,
    invitedBy: ctx.user.id,
    expiresAt,
    createdAt: now,
  });

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "invitation.created",
    targetType: "invitation",
    targetId: id,
    targetLabel: normalized,
    metadata: { role: input.role, expiresAt: expiresAt.toISOString() },
  });

  const baseUrl = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  return c.json(
    {
      invitation: {
        id,
        email: normalized,
        role: input.role,
        expiresAt,
      },
      inviteUrl: `${baseUrl}/register?invite=${encodeURIComponent(token)}&email=${encodeURIComponent(normalized)}`,
    },
    201,
  );
});

adminRoutes.delete("/invitations/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, { requireReauth: true });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(invitation)
    .where(and(eq(invitation.id, id)))
    .returning({ id: invitation.id, email: invitation.email });
  if (deleted.length === 0) return c.json({ error: "Invitation not found" }, 404);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "invitation.revoked",
    targetType: "invitation",
    targetId: id,
    targetLabel: deleted[0].email,
  });
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// System-wide Audit Log & Platform Settings
// ---------------------------------------------------------------------------

adminRoutes.get("/audit", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const logs = await queryAuditLogs(db, {
    q: c.req.query("q"),
    action: c.req.query("action"),
    targetType: c.req.query("targetType"),
    actorId: c.req.query("actorId"),
    limit: Number(c.req.query("limit") ?? "50"),
    offset: Number(c.req.query("offset") ?? "0"),
  });
  return c.json({ logs });
});

adminRoutes.get("/audit/export", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const logs = await queryAuditLogs(db, {
    q: c.req.query("q"),
    action: c.req.query("action"),
    targetType: c.req.query("targetType"),
    limit: 200,
    offset: 0,
  });

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "audit.exported",
    targetType: "audit_log",
  });

  c.header("Content-Disposition", 'attachment; filename="auth-audit-log.json"');
  return c.json({
    exportedAt: new Date().toISOString(),
    issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
    logs,
  });
});

adminRoutes.get("/settings", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const settings = await getPlatformSettings(db, c.env);

  return c.json({
    settings,
    status: {
      issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
      emailConfigured: canDeliverEmail(c.env),
      emailSender: c.env.EMAIL_FROM_ADDRESS ?? "auth@mail.amansanoj.com",
      avatarStorageConfigured: Boolean(c.env.AVATARS),
      environment: c.env.ENVIRONMENT ?? "production",
    },
  });
});

adminRoutes.patch("/settings", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, {
    requireReauth: true,
    superadminOnly: true,
  });
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = platformSettingsPatchSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid settings payload", details: parsed.error.flatten() }, 400);
  }

  const db = drizzle(c.env.DB, { schema });
  await updatePlatformSettings(db, parsed.data, ctx.user.id);
  const updated = await getPlatformSettings(db, c.env);

  await logAuditEvent(db, {
    ...actorFrom(ctx, c),
    action: "settings.updated",
    targetType: "platform_setting",
    metadata: parsed.data,
  });

  return c.json({ settings: updated });
});
