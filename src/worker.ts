import {
  oauthProviderAuthServerMetadata,
  oauthProviderOpenIdConfigMetadata,
  verifyOAuthQueryParams,
} from "@better-auth/oauth-provider";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import * as schema from "./db/schema";
import { oauthClient } from "./db/schema";
import type { Env } from "./env";
import docsSlugs from "./generated/docs-slugs.json";
import { createRuntimeAuth } from "./lib/auth";
import { canDeliverEmail } from "./lib/email";
import {
  getOwnerBootstrapState,
  resolveEffectiveRegistrationPolicy,
} from "./lib/registration-policy";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";

const pages = new Set([
  "/",
  "/profile",
  "/security",
  "/sessions",
  "/applications",
  "/activity",
  "/admin",
  "/admin/users",
  "/admin/clients",
  "/admin/resources",
  "/admin/invitations",
  "/admin/audit",
  "/admin/settings",
  "/sign-in",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/consent",
  "/two-factor",
  "/error",
  "/privacy",
  "/docs",
  ...docsSlugs.map((slug) => `/docs/${slug}`),
]);
const MAX_API_BODY_BYTES = 64 * 1024;
const MAX_AVATAR_UPLOAD_BYTES = 1024 * 1024 + 32 * 1024;

function isKnownPage(path: string): boolean {
  if (pages.has(path)) return true;
  return /^\/admin\/users\/[^/]+$/.test(path);
}

export function createApp() {
  const app = new Hono<{ Bindings: Env }>();

  // Request correlation ID & strict security headers
  app.use("*", async (c, next) => {
    const requestId = crypto.randomUUID();
    await next();

    c.header("X-Request-Id", requestId);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "no-referrer");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
    c.header(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https://fonts.googleapis.com",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; "),
    );

    const url = new URL(c.req.url);
    if (url.protocol === "https:") {
      // Host-only HSTS; does not includeSubDomains so sibling services remain unaffected.
      c.header("Strict-Transport-Security", "max-age=31536000");
    }

    const path = url.pathname;
    if (
      path === "/" ||
      c.res.status >= 400 ||
      path.startsWith("/api/") ||
      path.startsWith("/oauth2/") ||
      path.startsWith("/sign-in") ||
      path.startsWith("/register") ||
      path.startsWith("/verify-email") ||
      path.startsWith("/forgot-password") ||
      path.startsWith("/reset-password") ||
      path.startsWith("/consent") ||
      path.startsWith("/two-factor") ||
      path.startsWith("/error") ||
      path.startsWith("/security") ||
      path.startsWith("/sessions") ||
      path.startsWith("/applications") ||
      path.startsWith("/activity") ||
      path.startsWith("/profile") ||
      path.startsWith("/admin")
    ) {
      c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
      c.header("Pragma", "no-cache");
      c.header("X-Robots-Tag", "noindex, nofollow");
    }
  });

  // Bound request body size on /api/* (1 MB for avatar uploads, 64 KB elsewhere)
  app.use("/api/*", async (c, next) => {
    const contentLength = Number(c.req.header("content-length") ?? "0");
    const limit =
      c.req.path === "/api/account/avatar" && c.req.method === "POST"
        ? MAX_AVATAR_UPLOAD_BYTES
        : MAX_API_BODY_BYTES;
    if (Number.isFinite(contentLength) && contentLength > limit) {
      return c.json({ error: "Request body too large" }, 413);
    }
    return next();
  });

  // Distributed rate limiting on sensitive auth, token, OAuth, and admin routes
  app.use("/api/*", async (c, next) => {
    const ip = c.req.header("cf-connecting-ip") ?? "local";
    const path = new URL(c.req.url).pathname;

    if (
      path.includes("/oauth2/token") ||
      path.includes("/oauth2/introspect") ||
      path.includes("/oauth2/revoke")
    ) {
      if (c.env.TOKEN_RATE_LIMIT) {
        const { success } = await c.env.TOKEN_RATE_LIMIT.limit({ key: `token:${ip}` });
        if (!success) return c.json({ error: "rate_limit_exceeded" }, 429);
      }
    } else if (
      (c.req.method === "POST" || c.req.method === "PATCH" || c.req.method === "DELETE") &&
      (path.includes("/sign-in") ||
        path.includes("/sign-up") ||
        path.includes("/request-password-reset") ||
        path.includes("/forget-password") ||
        path.includes("/reset-password") ||
        path.includes("/two-factor/") ||
        path.includes("/passkey/") ||
        path.includes("/change-email") ||
        path.includes("/change-password") ||
        path.includes("/delete-user") ||
        path.startsWith("/api/account/") ||
        path.includes("/send-verification-email") ||
        path.startsWith("/api/admin/"))
    ) {
      if (c.env.AUTH_RATE_LIMIT) {
        const { success } = await c.env.AUTH_RATE_LIMIT.limit({ key: `auth:${ip}` });
        if (!success) return c.json({ error: "Too many requests. Try again shortly." }, 429);
      }
    } else if (path.startsWith("/api/oauth/")) {
      if (c.env.AUTH_RATE_LIMIT) {
        const { success } = await c.env.AUTH_RATE_LIMIT.limit({ key: `meta:${ip}` });
        if (!success) return c.json({ error: "Too many requests. Try again shortly." }, 429);
      }
    }
    return next();
  });

  app.get("/health", (c) => {
    return c.json({
      status: "ok",
      service: "auth",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/policy", async (c) => {
    const db = drizzle(c.env.DB, { schema });
    const [registrationPolicy, state] = await Promise.all([
      resolveEffectiveRegistrationPolicy(c.env, db),
      getOwnerBootstrapState(c.env, db),
    ]);
    return c.json({
      registrationPolicy,
      ...state,
    });
  });

  app.get("/api/avatars/:userId/:filename", async (c) => {
    if (!c.env.AVATARS) return c.json({ error: "Not found" }, 404);
    const userId = c.req.param("userId").replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = c.req.param("filename");
    if (!userId || !/^[a-f0-9-]+\.(png|jpg|webp)$/i.test(filename)) {
      return c.json({ error: "Not found" }, 404);
    }
    const obj = await c.env.AVATARS.get(`avatars/${userId}/${filename}`);
    if (!obj) return c.json({ error: "Not found" }, 404);
    const headers = new Headers();
    headers.set("Content-Type", obj.httpMetadata?.contentType ?? "application/octet-stream");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(await obj.arrayBuffer(), { headers });
  });

  // Server-verified OAuth consent context using Better Auth's signed query verification.
  app.get("/api/oauth/consent-context", async (c) => {
    const secret = c.env.BETTER_AUTH_SECRET;
    if (!secret) return c.json({ error: "Server configuration error" }, 500);

    const url = new URL(c.req.url);
    const rawQuery = url.search.startsWith("?") ? url.search.slice(1) : url.search;
    if (!rawQuery) {
      return c.json({ error: "Missing signed authorization parameters." }, 400);
    }

    const isValid = await verifyOAuthQueryParams(rawQuery, secret).catch(() => false);
    if (!isValid) {
      return c.json({ error: "Invalid or expired authorization request." }, 400);
    }

    const params = new URLSearchParams(rawQuery);
    const clientId = params.get("client_id") ?? "";
    if (!clientId) {
      return c.json({ error: "Missing client_id in signed authorization request." }, 400);
    }

    const db = drizzle(c.env.DB, { schema });
    const [client] = await db
      .select({
        clientId: oauthClient.clientId,
        name: oauthClient.name,
        uri: oauthClient.uri,
        icon: oauthClient.icon,
        scopes: oauthClient.scopes,
      })
      .from(oauthClient)
      .where(eq(oauthClient.clientId, clientId))
      .limit(1);

    if (!client) return c.json({ error: "Client not found" }, 404);

    const scopeStr = params.get("scope") ?? "";
    const scopes = scopeStr
      .split(" ")
      .map((s) => s.trim())
      .filter(Boolean);

    const resources = params.getAll("resource").filter(Boolean);

    return c.json({
      client,
      scopes,
      resources,
    });
  });

  // Root-level OAuth 2.1 & OIDC discovery endpoints
  app.get("/.well-known/openid-configuration", async (c) => {
    const auth = await createRuntimeAuth(c.env, c.req.raw);
    return oauthProviderOpenIdConfigMetadata(auth)(c.req.raw);
  });

  app.get("/.well-known/oauth-authorization-server", async (c) => {
    const auth = await createRuntimeAuth(c.env, c.req.raw);
    return oauthProviderAuthServerMetadata(auth)(c.req.raw);
  });

  app.get("/.well-known/jwks.json", async (c) => {
    const auth = await createRuntimeAuth(c.env, c.req.raw);
    const baseUrl = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
    return auth.handler(new Request(`${baseUrl}/api/auth/jwks`, { method: "GET" }));
  });

  app.route("/api/account", accountRoutes);
  app.route("/api/admin", adminRoutes);

  // Better Auth catch-all
  app.all("/api/auth/*", async (c) => {
    const path = c.req.path;
    const publicEmailRequest =
      path === "/api/auth/request-password-reset" || path === "/api/auth/send-verification-email";
    // Check before looking up any account or creating an unverified owner. Better Auth
    // logs and absorbs delivery exceptions in runInBackgroundOrAwait.
    if (
      c.req.method === "POST" &&
      (publicEmailRequest ||
        path === "/api/auth/sign-up/email" ||
        path === "/api/auth/change-email") &&
      !canDeliverEmail(c.env)
    ) {
      return c.json({ message: "Email delivery is unavailable. Try again later." }, 503);
    }
    // Keep the transport's latency out of public recovery and resend responses.
    const background =
      publicEmailRequest && c.env.ENVIRONMENT === "production"
        ? (task: Promise<unknown>) => c.executionCtx.waitUntil(task)
        : undefined;
    const auth = await createRuntimeAuth(c.env, c.req.raw, background);
    return auth.handler(c.req.raw);
  });

  // Unknown API / OAuth / well-known routes must return 404 JSON, never SPA HTML.
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));
  app.all("/.well-known/*", (c) => c.json({ error: "Not found" }, 404));
  app.all("/oauth2/*", (c) => c.json({ error: "Not found" }, 404));

  // Cloudflare serves matching assets first. Only known client routes get a successful shell.
  app.all("*", async (c) => {
    if (!c.env.ASSETS || !["GET", "HEAD"].includes(c.req.method))
      return c.json({ error: "Not found" }, 404);
    const path = c.req.path;
    if (path.endsWith("/") && isKnownPage(path.slice(0, -1))) {
      const url = new URL(c.req.url);
      url.pathname = path.slice(0, -1);
      return c.redirect(url.href, 308);
    }
    if (
      !isKnownPage(path) &&
      (path.includes(".") || !c.req.header("accept")?.includes("text/html"))
    )
      return c.json({ error: "Not found" }, 404);
    if (isKnownPage(path) && (path === "/docs" || path.startsWith("/docs/"))) {
      const docAsset = path === "/docs" ? "/docs.html" : `${path}.html`;
      const prerendered = await c.env.ASSETS.fetch(new URL(docAsset, c.req.url), {
        method: c.req.method,
      });
      if (prerendered.ok && prerendered.headers.get("content-type")?.includes("text/html")) {
        return prerendered;
      }
    }
    const shell = await c.env.ASSETS.fetch(new URL("/", c.req.url), { method: c.req.method });
    return new Response(shell.body, {
      headers: shell.headers,
      status: isKnownPage(path) ? shell.status : 404,
    });
  });

  return app;
}

const app = createApp();
export default app;
