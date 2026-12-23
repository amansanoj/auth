import {
  oauthProviderAuthServerMetadata,
  oauthProviderOpenIdConfigMetadata,
} from "@better-auth/oauth-provider";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { oauthClient } from "./db/schema";
import type { Env } from "./env";
import { createAuth } from "./lib/auth";
import { getRegistrationPolicy } from "./lib/registration-policy";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";

export function createApp() {
  const app = new Hono<{ Bindings: Env }>();

  // Request correlation ID & strict security headers
  app.use("*", async (c, next) => {
    const requestId = c.req.header("x-request-id") ?? crypto.randomUUID();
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
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: https:",
        "connect-src 'self'",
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
      path.startsWith("/api/") ||
      path.startsWith("/oauth2/") ||
      path.startsWith("/sign-in") ||
      path.startsWith("/register") ||
      path.startsWith("/consent") ||
      path.startsWith("/two-factor") ||
      path.startsWith("/security") ||
      path.startsWith("/sessions") ||
      path.startsWith("/applications") ||
      path.startsWith("/activity") ||
      path.startsWith("/profile") ||
      path.startsWith("/admin")
    ) {
      c.header("Cache-Control", "no-store, no-cache, must-revalidate, private");
      c.header("Pragma", "no-cache");
    }
  });

  // Distributed rate limiting on sensitive auth & token routes
  app.use("/api/auth/*", async (c, next) => {
    const ip = c.req.header("cf-connecting-ip") ?? "local";
    const path = new URL(c.req.url).pathname;

    if (path.includes("/oauth2/token") || path.includes("/oauth2/introspect")) {
      if (c.env.TOKEN_RATE_LIMIT) {
        const { success } = await c.env.TOKEN_RATE_LIMIT.limit({ key: `token:${ip}` });
        if (!success) return c.json({ error: "rate_limit_exceeded" }, 429);
      }
    } else if (
      c.req.method === "POST" &&
      (path.includes("/sign-in") ||
        path.includes("/sign-up") ||
        path.includes("/forget-password") ||
        path.includes("/reset-password") ||
        path.includes("/two-factor") ||
        path.includes("/send-verification-email"))
    ) {
      if (c.env.AUTH_RATE_LIMIT) {
        const { success } = await c.env.AUTH_RATE_LIMIT.limit({ key: `auth:${ip}` });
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

  app.get("/api/policy", (c) => {
    return c.json({
      registrationPolicy: getRegistrationPolicy(c.env),
    });
  });

  // Verified OAuth client metadata for consent screen (never trust URL query params)
  app.get("/api/oauth/client-info", async (c) => {
    const clientId = c.req.query("client_id");
    if (!clientId) return c.json({ error: "client_id is required" }, 400);

    const db = drizzle(c.env.DB);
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
    return c.json({ client });
  });

  // Root-level OAuth 2.1 & OIDC discovery endpoints
  app.get("/.well-known/openid-configuration", async (c) => {
    const auth = createAuth(c.env, c.req.raw);
    return oauthProviderOpenIdConfigMetadata(auth)(c.req.raw);
  });

  app.get("/.well-known/oauth-authorization-server", async (c) => {
    const auth = createAuth(c.env, c.req.raw);
    return oauthProviderAuthServerMetadata(auth)(c.req.raw);
  });

  app.get("/.well-known/jwks.json", async (c) => {
    const auth = createAuth(c.env, c.req.raw);
    const baseUrl = c.env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
    return auth.handler(new Request(`${baseUrl}/api/auth/jwks`, { method: "GET" }));
  });

  app.route("/api/account", accountRoutes);
  app.route("/api/admin", adminRoutes);

  // Better Auth catch-all
  app.all("/api/auth/*", async (c) => {
    const auth = createAuth(c.env, c.req.raw);
    return auth.handler(c.req.raw);
  });

  // Static Assets / SPA fallback
  app.all("*", async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.json({ error: "Not found" }, 404);
  });

  return app;
}

const app = createApp();
export default app;
