import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import * as schema from "../db/schema";
import {
  account,
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
  passkey as passkeyTable,
  session as sessionTable,
  user as userTable,
} from "../db/schema";
import type { Env } from "../env";
import { createAuth } from "../lib/auth";
import {
  MAX_AVATAR_BYTES,
  buildAvatarPublicUrl,
  createAvatarObjectKey,
  extractOwnedAvatarKey,
  validateAvatarBytes,
} from "../lib/avatar";
import { oauthList } from "../lib/oauth-list";
import { getPlatformSettings } from "../lib/platform-settings";
import { getReauthRemainingSeconds, isRecentlyAuthenticated } from "../lib/reauth";
import { verifySameOriginCsrf } from "../lib/security";
import { listSecurityEvents, logSecurityEvent } from "../lib/security-events";

export const accountRoutes = new Hono<{ Bindings: Env }>();

accountRoutes.use("*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const baseOrigin = new URL(c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com").origin;
    const csrf = verifySameOriginCsrf(c.req.raw, baseOrigin);
    if (!csrf.valid) {
      return c.json({ error: csrf.reason ?? "Cross-origin request rejected." }, 403);
    }
  }
  return next();
});

async function requireSession(env: Env, request: Request) {
  const auth = createAuth(env, request);
  const data = await auth.api.getSession({ headers: request.headers });
  if (!data?.user || !data?.session) {
    return null;
  }
  return { auth, user: data.user, session: data.session };
}

accountRoutes.get("/overview", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  const [passkeys, accounts, sessions, grants] = await Promise.all([
    db
      .select({
        id: passkeyTable.id,
        name: passkeyTable.name,
        deviceType: passkeyTable.deviceType,
        backedUp: passkeyTable.backedUp,
        createdAt: passkeyTable.createdAt,
      })
      .from(passkeyTable)
      .where(eq(passkeyTable.userId, ctx.user.id)),
    db
      .select({ id: account.id, providerId: account.providerId, password: account.password })
      .from(account)
      .where(eq(account.userId, ctx.user.id)),
    db
      .select({ id: sessionTable.id })
      .from(sessionTable)
      .where(and(eq(sessionTable.userId, ctx.user.id), gt(sessionTable.expiresAt, new Date()))),
    db
      .select({ id: oauthConsent.id })
      .from(oauthConsent)
      .where(eq(oauthConsent.userId, ctx.user.id)),
  ]);

  const hasPassword = accounts.some((a) => a.providerId === "credential" && Boolean(a.password));

  return c.json({
    user: {
      id: ctx.user.id,
      name: ctx.user.name,
      email: ctx.user.email,
      image: ctx.user.image ?? null,
      emailVerified: ctx.user.emailVerified,
      role: (ctx.user as { role?: string }).role ?? "user",
      twoFactorEnabled: Boolean((ctx.user as { twoFactorEnabled?: boolean }).twoFactorEnabled),
      createdAt: ctx.user.createdAt,
    },
    methods: {
      hasPassword,
      passkeyCount: passkeys.length,
      passkeys,
      twoFactorEnabled: Boolean((ctx.user as { twoFactorEnabled?: boolean }).twoFactorEnabled),
    },
    counts: {
      sessions: sessions.length,
      applications: grants.length,
    },
    reauth: {
      recent: isRecentlyAuthenticated(ctx.session),
      remainingSeconds: getReauthRemainingSeconds(ctx.session),
    },
  });
});

accountRoutes.get("/activity", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const limit = Number(c.req.query("limit") ?? "50");
  const offset = Number(c.req.query("offset") ?? "0");
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(offset) || offset < 0)
    return c.json({ error: "Use a positive limit and a nonnegative offset." }, 400);
  const db = drizzle(c.env.DB, { schema });
  const events = await listSecurityEvents(db, ctx.user.id, limit, offset);
  return c.json({ events });
});

accountRoutes.get("/sessions", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  const rows = await db
    .select({
      id: sessionTable.id,
      createdAt: sessionTable.createdAt,
      updatedAt: sessionTable.updatedAt,
      expiresAt: sessionTable.expiresAt,
      ipAddress: sessionTable.ipAddress,
      userAgent: sessionTable.userAgent,
    })
    .from(sessionTable)
    .where(and(eq(sessionTable.userId, ctx.user.id), gt(sessionTable.expiresAt, new Date())))
    .orderBy(desc(sessionTable.createdAt));

  return c.json({
    sessions: rows.map((row) => ({
      ...row,
      isCurrent: row.id === ctx.session.id,
    })),
  });
});

accountRoutes.delete("/sessions/:id", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(sessionTable)
    .where(and(eq(sessionTable.id, id), eq(sessionTable.userId, ctx.user.id)))
    .returning({ id: sessionTable.id });

  if (deleted.length === 0) {
    return c.json({ error: "Session not found" }, 404);
  }

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "session_revoked",
    description: "Revoked active session",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { sessionId: id },
  });

  return c.json({ ok: true });
});

accountRoutes.post("/sessions/revoke-others", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  await db
    .delete(sessionTable)
    .where(and(eq(sessionTable.userId, ctx.user.id), ne(sessionTable.id, ctx.session.id)));

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "other_sessions_revoked",
    description: "Signed out of all other sessions",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  });

  return c.json({ ok: true });
});

accountRoutes.post("/passkeys/:id/rename", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);
  if (!isRecentlyAuthenticated(ctx.session)) {
    return c.json({ error: "Recent authentication required", code: "REAUTH_REQUIRED" }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as { name?: string };
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 64) : "";
  if (!name) {
    return c.json({ error: "Passkey name is required" }, 400);
  }

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const updated = await db
    .update(passkeyTable)
    .set({ name })
    .where(and(eq(passkeyTable.id, id), eq(passkeyTable.userId, ctx.user.id)))
    .returning({ id: passkeyTable.id, name: passkeyTable.name });

  if (updated.length === 0) {
    return c.json({ error: "Passkey not found" }, 404);
  }

  return c.json({ passkey: updated[0] });
});

accountRoutes.delete("/passkeys/:id", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);
  if (!isRecentlyAuthenticated(ctx.session)) {
    return c.json({ error: "Recent authentication required", code: "REAUTH_REQUIRED" }, 403);
  }

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const [passkeys, accounts] = await Promise.all([
    db
      .select({ id: passkeyTable.id, name: passkeyTable.name })
      .from(passkeyTable)
      .where(eq(passkeyTable.userId, ctx.user.id)),
    db
      .select({ providerId: account.providerId, password: account.password })
      .from(account)
      .where(eq(account.userId, ctx.user.id)),
  ]);

  const target = passkeys.find((p) => p.id === id);
  if (!target) {
    return c.json({ error: "Passkey not found" }, 404);
  }

  const hasPassword = accounts.some((a) => a.providerId === "credential" && Boolean(a.password));
  if (!hasPassword && passkeys.length <= 1) {
    return c.json(
      {
        error: "Cannot remove your final passkey without a password credential configured.",
      },
      400,
    );
  }

  // Recheck the remaining methods in the write itself if two devices remove keys at once.
  const removed = await db
    .delete(passkeyTable)
    .where(
      and(
        eq(passkeyTable.id, id),
        eq(passkeyTable.userId, ctx.user.id),
        sql`(EXISTS (SELECT 1 FROM ${passkeyTable} WHERE ${passkeyTable.userId} = ${ctx.user.id} AND ${passkeyTable.id} != ${id})
    OR EXISTS (SELECT 1 FROM ${account} WHERE ${account.userId} = ${ctx.user.id} AND ${account.providerId} = 'credential' AND length(${account.password}) > 0))`,
      ),
    )
    .returning({ id: passkeyTable.id });
  if (!removed.length)
    return c.json({ error: "Sign-in methods changed. Refresh before removing this passkey." }, 409);

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "passkey_removed",
    description: `Removed passkey${target.name ? ` (${target.name})` : ""}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  });

  return c.json({ ok: true });
});

accountRoutes.get("/grants", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  const consents = await db
    .select({
      id: oauthConsent.id,
      clientId: oauthConsent.clientId,
      scopes: oauthConsent.scopes,
      resources: oauthConsent.resources,
      createdAt: oauthConsent.createdAt,
      updatedAt: oauthConsent.updatedAt,
      clientName: oauthClient.name,
      clientUri: oauthClient.uri,
      clientIcon: oauthClient.icon,
    })
    .from(oauthConsent)
    .leftJoin(oauthClient, eq(oauthConsent.clientId, oauthClient.clientId))
    .where(eq(oauthConsent.userId, ctx.user.id));

  return c.json({
    grants: consents.map((g) => ({
      ...g,
      scopes: oauthList(g.scopes),
      resources: oauthList(g.resources),
    })),
  });
});

accountRoutes.delete("/grants/:clientId", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const now = new Date();

  await Promise.all([
    db
      .delete(oauthConsent)
      .where(and(eq(oauthConsent.userId, ctx.user.id), eq(oauthConsent.clientId, clientId))),
    db
      .update(oauthRefreshToken)
      .set({ revoked: now })
      .where(
        and(eq(oauthRefreshToken.userId, ctx.user.id), eq(oauthRefreshToken.clientId, clientId)),
      ),
    db
      .update(oauthAccessToken)
      .set({ revoked: now })
      .where(
        and(eq(oauthAccessToken.userId, ctx.user.id), eq(oauthAccessToken.clientId, clientId)),
      ),
  ]);

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "oauth_consent_revoked",
    description: "Revoked application authorization",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });

  return c.json({ ok: true });
});

accountRoutes.post("/avatar", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);
  if (!c.env.AVATARS) {
    return c.json({ error: "Avatar storage is not configured." }, 503);
  }

  let rawBytes: Uint8Array;
  const contentType = c.req.header("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const formData = await c.req.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      return c.json({ error: "Image file is required." }, 400);
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return c.json({ error: "Image must be 1 MB or smaller." }, 413);
    }
    rawBytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const buf = await c.req.arrayBuffer();
    if (buf.byteLength > MAX_AVATAR_BYTES) {
      return c.json({ error: "Image must be 1 MB or smaller." }, 413);
    }
    rawBytes = new Uint8Array(buf);
  }

  const validated = validateAvatarBytes(rawBytes);
  if (!validated) {
    return c.json({ error: "Upload a valid PNG, JPEG, or WebP image (max 1 MB)." }, 400);
  }

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const key = createAvatarObjectKey(ctx.user.id, validated.ext);
  await c.env.AVATARS.put(key, validated.bytes, {
    httpMetadata: {
      contentType: validated.contentType,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  const db = drizzle(c.env.DB, { schema });
  const oldKey = extractOwnedAvatarKey(ctx.user.image, ctx.user.id, baseURL);
  const newUrl = buildAvatarPublicUrl(baseURL, key);
  await db
    .update(userTable)
    .set({ image: newUrl, updatedAt: new Date() })
    .where(eq(userTable.id, ctx.user.id));

  if (oldKey && oldKey !== key) {
    await c.env.AVATARS.delete(oldKey).catch(() => {});
  }

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "avatar_updated",
    description: "Updated profile picture",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  });

  return c.json({ image: newUrl });
});

accountRoutes.delete("/avatar", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const baseURL = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const oldKey = extractOwnedAvatarKey(ctx.user.image, ctx.user.id, baseURL);
  const db = drizzle(c.env.DB, { schema });

  await db
    .update(userTable)
    .set({ image: null, updatedAt: new Date() })
    .where(eq(userTable.id, ctx.user.id));

  if (oldKey && c.env.AVATARS) {
    await c.env.AVATARS.delete(oldKey).catch(() => {});
  }

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "avatar_removed",
    description: "Removed profile picture",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  });

  return c.json({ image: null });
});

accountRoutes.post("/reauth", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const body = (await c.req.json().catch(() => ({}))) as { password?: string };
  if (typeof body.password !== "string" || !body.password) {
    return c.json({ error: "Password is required for step-up verification." }, 400);
  }

  const db = drizzle(c.env.DB, { schema });
  const [credAccount] = await db
    .select({ password: account.password })
    .from(account)
    .where(and(eq(account.userId, ctx.user.id), eq(account.providerId, "credential")))
    .limit(1);

  if (!credAccount?.password) {
    return c.json(
      { error: "No password is configured on this account. Sign in again to continue." },
      400,
    );
  }

  const authCtx = await ctx.auth.$context;
  const valid = await authCtx.password.verify({
    hash: credAccount.password,
    password: body.password,
  });

  if (!valid) {
    return c.json({ error: "Incorrect password." }, 403);
  }

  const settings = await getPlatformSettings(db, c.env);
  await db
    .update(sessionTable)
    .set({ createdAt: new Date(), updatedAt: new Date() })
    .where(eq(sessionTable.id, ctx.session.id));

  return c.json({
    ok: true,
    reauth: {
      recent: true,
      remainingSeconds: settings.reauthWindowSeconds,
    },
  });
});

accountRoutes.get("/export", async (c) => {
  const ctx = await requireSession(c.env, c.req.raw);
  if (!ctx) return c.json({ error: "Unauthorized" }, 401);

  const db = drizzle(c.env.DB, { schema });
  const [userRow] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      email: userTable.email,
      image: userTable.image,
      emailVerified: userTable.emailVerified,
      role: userTable.role,
      twoFactorEnabled: userTable.twoFactorEnabled,
      createdAt: userTable.createdAt,
      updatedAt: userTable.updatedAt,
    })
    .from(userTable)
    .where(eq(userTable.id, ctx.user.id))
    .limit(1);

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
      .where(eq(passkeyTable.userId, ctx.user.id)),
    db
      .select({
        clientId: oauthConsent.clientId,
        scopes: oauthConsent.scopes,
        resources: oauthConsent.resources,
        createdAt: oauthConsent.createdAt,
      })
      .from(oauthConsent)
      .where(eq(oauthConsent.userId, ctx.user.id)),
    listSecurityEvents(db, ctx.user.id, 100, 0),
  ]);

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "account_exported",
    description: "Exported account identity data",
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
  });

  c.header("Content-Disposition", 'attachment; filename="auth-account.json"');
  return c.json({
    exportedAt: new Date().toISOString(),
    issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
    user: userRow,
    passkeys,
    connectedApplications: consents,
    securityActivity: events,
  });
});
