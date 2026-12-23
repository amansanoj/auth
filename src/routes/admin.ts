import { and, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import * as schema from "../db/schema";
import { invitation, oauthClient, oauthClientResource, oauthResource } from "../db/schema";
import type { Env } from "../env";
import { DEFAULT_SCOPES, createAuth } from "../lib/auth";
import { oauthList } from "../lib/oauth-list";
import { isRecentlyAuthenticated } from "../lib/reauth";
import { getRegistrationPolicy } from "../lib/registration-policy";
import {
  normalizeEmail,
  sha256Hex,
  validateExternalMetadataUrl,
  validateOAuthRedirectUri,
  validateResourceUri,
  validateScopeName,
  verifySameOriginCsrf,
} from "../lib/security";
import { logSecurityEvent } from "../lib/security-events";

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

async function requireAdmin(env: Env, request: Request, requireReauth = false) {
  const auth = createAuth(env, request);
  const data = await auth.api.getSession({ headers: request.headers });
  if (!data?.user || !data?.session) {
    return { error: "Unauthorized", status: 401 as const };
  }
  const role = (data.user as { role?: string }).role;
  if (role !== "admin") {
    return { error: "Forbidden", status: 403 as const };
  }
  if (requireReauth && !isRecentlyAuthenticated(data.session)) {
    return {
      error: "Recent authentication required for administrative changes.",
      code: "REAUTH_REQUIRED",
      status: 403 as const,
    };
  }
  return { auth, user: data.user, session: data.session };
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
});

const createInviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["user", "admin"]).default("user"),
  expiresInHours: z.number().int().min(1).max(168).default(48),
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
  const ctx = await requireAdmin(c.env, c.req.raw, false);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  return c.json({
    registrationPolicy: getRegistrationPolicy(c.env),
    issuer: c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com",
    supportedScopes: [...DEFAULT_SCOPES],
  });
});

adminRoutes.get("/clients", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, false);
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
  const ctx = await requireAdmin(c.env, c.req.raw, true);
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
    description: `Registered OAuth client ${input.name} (${clientId})`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId, clientType: input.clientType },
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
  const ctx = await requireAdmin(c.env, c.req.raw, true);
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
    .returning({ clientId: oauthClient.clientId });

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
    description: `Updated OAuth client ${clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });

  return c.json({ ok: true });
});

adminRoutes.post("/clients/:clientId/rotate-secret", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const [existing] = await db
    .select({
      clientId: oauthClient.clientId,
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
    description: `Rotated client secret for ${clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });

  return c.json({ clientId, clientSecret: rotated.client_secret ?? null });
});

adminRoutes.delete("/clients/:clientId", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const clientId = c.req.param("clientId");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .returning({ clientId: oauthClient.clientId });

  if (deleted.length === 0) return c.json({ error: "Client not found" }, 404);

  await logSecurityEvent(db, {
    userId: ctx.user.id,
    eventType: "admin_client_deleted",
    description: `Deleted OAuth client ${clientId}`,
    ipAddress: c.req.header("cf-connecting-ip"),
    userAgent: c.req.header("user-agent"),
    metadata: { clientId },
  });

  return c.json({ ok: true });
});

adminRoutes.get("/resources", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, false);
  if ("error" in ctx) return c.json({ error: ctx.error }, ctx.status);

  const db = drizzle(c.env.DB, { schema });
  const resources = await db.select().from(oauthResource);
  return c.json({
    resources: resources.map((r) => ({ ...r, allowedScopes: oauthList(r.allowedScopes) })),
  });
});

adminRoutes.post("/resources", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createResourceSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid resource payload", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  const now = new Date();
  const db = drizzle(c.env.DB, { schema });

  const id = crypto.randomUUID();
  await db.insert(oauthResource).values({
    id,
    identifier: input.identifier,
    name: input.name,
    allowedScopes: input.allowedScopes,
    accessTokenTtl: input.accessTokenTtl,
    disabled: false,
    createdAt: now,
    updatedAt: now,
  });

  return c.json({ resource: { id, ...input } }, 201);
});

adminRoutes.delete("/resources/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(oauthResource)
    .where(eq(oauthResource.id, id))
    .returning({ id: oauthResource.id });

  if (deleted.length === 0) return c.json({ error: "Resource not found" }, 404);
  return c.json({ ok: true });
});

adminRoutes.get("/invitations", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, false);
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
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const parsed = createInviteSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: "Invalid invitation payload" }, 400);
  }
  const input = parsed.data;
  const token = generateSecretToken(24);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.expiresInHours * 3600 * 1000);
  const db = drizzle(c.env.DB, { schema });

  const id = crypto.randomUUID();
  await db.insert(invitation).values({
    id,
    email: normalizeEmail(input.email),
    tokenHash,
    role: input.role,
    invitedBy: ctx.user.id,
    expiresAt,
    createdAt: now,
  });

  const baseUrl = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  return c.json(
    {
      invitation: {
        id,
        email: normalizeEmail(input.email),
        role: input.role,
        expiresAt,
      },
      inviteUrl: `${baseUrl}/register?invite=${encodeURIComponent(token)}&email=${encodeURIComponent(normalizeEmail(input.email))}`,
    },
    201,
  );
});

adminRoutes.delete("/invitations/:id", async (c) => {
  const ctx = await requireAdmin(c.env, c.req.raw, true);
  if ("error" in ctx) return c.json({ error: ctx.error, code: ctx.code }, ctx.status);

  const id = c.req.param("id");
  const db = drizzle(c.env.DB, { schema });
  const deleted = await db
    .delete(invitation)
    .where(and(eq(invitation.id, id)))
    .returning({ id: invitation.id });
  if (deleted.length === 0) return c.json({ error: "Invitation not found" }, 404);
  return c.json({ ok: true });
});
