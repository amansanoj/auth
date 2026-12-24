import { describe, expect, it } from "bun:test";
import { type JSONWebKeySet, createLocalJWKSet, jwtVerify } from "jose";
import { getPlatformProxy } from "wrangler";
import type { Env } from "../src/env";
import { createApp } from "../src/worker";

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw
    .split(/,(?=[^;]+=[^;]+)/)
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function generatePkce() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = btoa(String.fromCharCode(...verifierBytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return { verifier, challenge };
}

describe("OAuth 2.1, OIDC & Remote MCP Interoperability", () => {
  it("completes full PKCE authorization code flow, issues resource-bound JWT, verifies scopes, rotates refresh tokens, and revokes", async () => {
    const platform = await getPlatformProxy<Env>({ configPath: "./wrangler.jsonc" });
    const app = createApp();
    const env: Env = {
      ...platform.env,
      AUTH_RATE_LIMIT: undefined,
      TOKEN_RATE_LIMIT: undefined,
      ENVIRONMENT: "test",
      AUTH_BASE_URL: "http://localhost:8787",
      BETTER_AUTH_SECRET: "auth-local-test-secret-at-least-32-bytes-long",
      REGISTRATION_POLICY: "owner_only",
      OWNER_BOOTSTRAP_EMAIL: "owner-oauth@example.com",
    };

    let ownerId = "";
    let clientId = "";

    try {
      // 1. Discovery endpoints
      const oidcRes = await app.request(
        "http://localhost:8787/.well-known/openid-configuration",
        {},
        env,
      );
      expect(oidcRes.status).toBe(200);
      const oidc = (await oidcRes.json()) as {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        jwks_uri: string;
        code_challenge_methods_supported: string[];
      };
      expect(oidc.issuer).toBe("http://localhost:8787");
      expect(oidc.code_challenge_methods_supported).toContain("S256");

      const asRes = await app.request(
        "http://localhost:8787/.well-known/oauth-authorization-server",
        {},
        env,
      );
      expect(asRes.status).toBe(200);

      // 2. Sign up owner
      const signup = await app.request(
        "http://localhost:8787/api/auth/sign-up/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Owner",
            email: "owner-oauth@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(signup.status).toBe(200);
      ownerId = ((await signup.json()) as { user: { id: string } }).user.id;
      const ownerCookie = extractCookie(signup);

      // 3. Register confidential client linked to Parts MCP resource
      const createClientRes = await app.request(
        "http://localhost:8787/api/admin/clients",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({
            name: "Parts MCP Test Client",
            clientType: "confidential",
            redirectUris: ["https://parts.amansanoj.com/callback"],
            scopes: ["openid", "profile", "email", "offline_access", "inventory:read"],
            resources: ["https://parts.amansanoj.com/mcp"],
          }),
        },
        env,
      );
      expect(createClientRes.status).toBe(201);
      const created = (await createClientRes.json()) as {
        client: { clientId: string };
        clientSecret: string;
      };
      clientId = created.client.clientId;
      const clientSecret = created.clientSecret;
      expect(clientSecret).toBeTruthy();

      // 4. Adversarial: Invalid redirect URI rejected
      const pkce = await generatePkce();
      const badRedirectRes = await app.request(
        `http://localhost:8787/api/auth/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent("https://evil.example.com/cb")}&scope=openid&code_challenge=${pkce.challenge}&code_challenge_method=S256`,
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(badRedirectRes.status).toBe(302);
      const badLoc = badRedirectRes.headers.get("location") ?? "";
      expect(badLoc).not.toContain("evil.example.com");
      expect(badLoc).not.toContain("code=");

      // 5. Authorize -> redirects to /consent
      const authzParams = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: "https://parts.amansanoj.com/callback",
        scope: "openid profile email offline_access inventory:read",
        resource: "https://parts.amansanoj.com/mcp",
        code_challenge: pkce.challenge,
        code_challenge_method: "S256",
        state: "test-state-123",
      });
      const authzRes = await app.request(
        `http://localhost:8787/api/auth/oauth2/authorize?${authzParams.toString()}`,
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(authzRes.status).toBe(302);
      const consentLocation = authzRes.headers.get("location") ?? "";
      expect(consentLocation).toContain("/consent");

      // Extract signed oauth_query / cookies from authorize redirect
      const consentCookie = extractCookie(authzRes) || ownerCookie;
      const consentUrl = new URL(consentLocation, "http://localhost:8787");
      const consentQuery = consentUrl.search;

      // 6. Approve consent -> returns redirect_uri with code
      const consentRes = await app.request(
        "http://localhost:8787/api/auth/oauth2/consent",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ accept: true, oauth_query: consentUrl.search.slice(1) }),
        },
        env,
      );
      expect(consentRes.status).toBe(200);
      const consentJson = (await consentRes.json()) as { redirect_uri?: string; url?: string };
      const callbackUrl = new URL(consentJson.redirect_uri ?? consentJson.url ?? "");
      const code = callbackUrl.searchParams.get("code");
      expect(code).toBeTruthy();
      expect(callbackUrl.searchParams.get("state")).toBe("test-state-123");

      // 7. Adversarial: Wrong PKCE verifier rejected
      const basicAuth = btoa(`${clientId}:${clientSecret}`);
      const wrongPkceRes = await app.request(
        "http://localhost:8787/api/auth/oauth2/token",
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${basicAuth}`,
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: code as string,
            redirect_uri: "https://parts.amansanoj.com/callback",
            code_verifier: "wrong-verifier-0000000000000000000000000000",
            resource: "https://parts.amansanoj.com/mcp",
          }).toString(),
        },
        env,
      );
      expect(wrongPkceRes.ok).toBe(false);

      // 8. Valid PKCE token exchange -> RFC 9068 JWT access token + ID token + refresh token
      const tokenRes = await app.request(
        "http://localhost:8787/api/auth/oauth2/token",
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${basicAuth}`,
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: code as string,
            redirect_uri: "https://parts.amansanoj.com/callback",
            code_verifier: pkce.verifier,
            resource: "https://parts.amansanoj.com/mcp",
          }).toString(),
        },
        env,
      );
      expect(tokenRes.status).toBe(200);
      const tokens = (await tokenRes.json()) as {
        access_token: string;
        id_token: string;
        refresh_token: string;
        token_type: string;
      };
      expect(tokens.access_token).toBeTruthy();
      expect(tokens.refresh_token).toBeTruthy();

      // 9. Verify resource-bound JWT against JWKS (Parts MCP Resource Server simulation)
      const jwksRes = await app.request("http://localhost:8787/.well-known/jwks.json", {}, env);
      expect(jwksRes.status).toBe(200);
      const jwks = (await jwksRes.json()) as JSONWebKeySet;
      const localJWKS = createLocalJWKSet(jwks);

      const verified = await jwtVerify(tokens.access_token, localJWKS, {
        issuer: "http://localhost:8787",
        audience: "https://parts.amansanoj.com/mcp",
      });
      expect(verified.payload.sub).toBe(ownerId);
      const scopes = String(verified.payload.scope ?? "").split(" ");
      expect(scopes).toContain("inventory:read");
      expect(scopes).not.toContain("inventory:write");

      // Adversarial: Wrong audience rejected
      await expect(
        jwtVerify(tokens.access_token, localJWKS, {
          issuer: "http://localhost:8787",
          audience: "https://other.amansanoj.com/mcp",
        }),
      ).rejects.toThrow();

      // 10. Refresh token rotation
      const refreshRes = await app.request(
        "http://localhost:8787/api/auth/oauth2/token",
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${basicAuth}`,
          },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: tokens.refresh_token,
            resource: "https://parts.amansanoj.com/mcp",
          }).toString(),
        },
        env,
      );
      expect(refreshRes.status).toBe(200);
      const rotated = (await refreshRes.json()) as {
        access_token: string;
        refresh_token?: string;
      };
      expect(rotated.access_token).toBeTruthy();

      if (rotated.refresh_token && rotated.refresh_token !== tokens.refresh_token) {
        // Replay old refresh token -> rejected!
        const replayRefreshRes = await app.request(
          "http://localhost:8787/api/auth/oauth2/token",
          {
            method: "POST",
            headers: {
              "content-type": "application/x-www-form-urlencoded",
              authorization: `Basic ${basicAuth}`,
            },
            body: new URLSearchParams({
              grant_type: "refresh_token",
              refresh_token: tokens.refresh_token,
              resource: "https://parts.amansanoj.com/mcp",
            }).toString(),
          },
          env,
        );
        expect(replayRefreshRes.ok).toBe(false);
      }

      // 11. Adversarial: Authorization code replay rejected (RFC 6749 §4.1.2 also revokes issued tokens)
      const replayCodeRes = await app.request(
        "http://localhost:8787/api/auth/oauth2/token",
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${basicAuth}`,
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: code as string,
            redirect_uri: "https://parts.amansanoj.com/callback",
            code_verifier: pkce.verifier,
            resource: "https://parts.amansanoj.com/mcp",
          }).toString(),
        },
        env,
      );
      expect(replayCodeRes.ok).toBe(false);

      // 12. Revoke grant from user account -> rotated refresh token stops working
      const revokeRes = await app.request(
        `http://localhost:8787/api/account/grants/${encodeURIComponent(clientId)}`,
        {
          method: "DELETE",
          headers: { cookie: ownerCookie, origin: "http://localhost:8787" },
        },
        env,
      );
      expect(revokeRes.status).toBe(200);

      const postRevokeRefresh = await app.request(
        "http://localhost:8787/api/auth/oauth2/token",
        {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            authorization: `Basic ${basicAuth}`,
          },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: rotated.refresh_token ?? tokens.refresh_token,
          }).toString(),
        },
        env,
      );
      expect(postRevokeRefresh.ok).toBe(false);

      // 12. Dynamic Protected Resource & OAuth Client registration (zero source edits)
      const dynResCreate = await app.request(
        "http://localhost:8787/api/admin/resources",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({
            name: "Notes MCP",
            identifier: "https://notes.amansanoj.com/mcp",
            allowedScopes: ["notes:read", "notes:write"],
            accessTokenTtl: 600,
          }),
        },
        env,
      );
      expect(dynResCreate.status).toBe(201);
      const dynResourceId = ((await dynResCreate.json()) as { resource: { id: string } }).resource
        .id;

      const dynClientCreate = await app.request(
        "http://localhost:8787/api/admin/clients",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({
            name: "Notes Web App",
            clientType: "public",
            redirectUris: ["https://notes.amansanoj.com/callback"],
            scopes: ["openid", "profile", "notes:read"],
            resources: ["https://notes.amansanoj.com/mcp"],
          }),
        },
        env,
      );
      expect(dynClientCreate.status).toBe(201);
      const dynClientId = ((await dynClientCreate.json()) as { client: { clientId: string } })
        .client.clientId;

      try {
        const dynPkce = await generatePkce();
        const dynAuthUrl = new URL("http://localhost:8787/api/auth/oauth2/authorize");
        dynAuthUrl.searchParams.set("response_type", "code");
        dynAuthUrl.searchParams.set("client_id", dynClientId);
        dynAuthUrl.searchParams.set("redirect_uri", "https://notes.amansanoj.com/callback");
        dynAuthUrl.searchParams.set("scope", "openid notes:read");
        dynAuthUrl.searchParams.set("resource", "https://notes.amansanoj.com/mcp");
        dynAuthUrl.searchParams.set("code_challenge", dynPkce.challenge);
        dynAuthUrl.searchParams.set("code_challenge_method", "S256");
        dynAuthUrl.searchParams.set("state", "dyn-state-1");

        const dynAuthRes = await app.request(
          dynAuthUrl.toString(),
          { headers: { cookie: ownerCookie } },
          env,
        );
        expect(dynAuthRes.status).toBe(302);
        const dynConsentLoc = new URL(
          dynAuthRes.headers.get("location") ?? "",
          "http://localhost:8787",
        );
        expect(dynConsentLoc.pathname).toBe("/consent");

        const dynApprove = await app.request(
          "http://localhost:8787/api/auth/oauth2/consent",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              cookie: ownerCookie,
              origin: "http://localhost:8787",
            },
            body: JSON.stringify({ accept: true, oauth_query: dynConsentLoc.search.slice(1) }),
          },
          env,
        );
        expect(dynApprove.status).toBe(200);
        const dynApproveJson = (await dynApprove.json()) as { redirect_uri?: string; url?: string };
        const dynRedirect = new URL(dynApproveJson.redirect_uri ?? dynApproveJson.url ?? "");
        const dynCode = dynRedirect.searchParams.get("code");
        expect(dynCode).toBeTruthy();

        const dynTokenRes = await app.request(
          "http://localhost:8787/api/auth/oauth2/token",
          {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              grant_type: "authorization_code",
              client_id: dynClientId,
              code: dynCode as string,
              redirect_uri: "https://notes.amansanoj.com/callback",
              code_verifier: dynPkce.verifier,
              resource: "https://notes.amansanoj.com/mcp",
            }).toString(),
          },
          env,
        );
        expect(dynTokenRes.status).toBe(200);
        const dynTokens = (await dynTokenRes.json()) as { access_token: string };
        const dynVerified = await jwtVerify(dynTokens.access_token, localJWKS, {
          issuer: "http://localhost:8787",
          audience: "https://notes.amansanoj.com/mcp",
        });
        expect(String(dynVerified.payload.scope ?? "").split(" ")).toContain("notes:read");
      } finally {
        await platform.env.DB.prepare("DELETE FROM oauth_client WHERE client_id = ?")
          .bind(dynClientId)
          .run();
        await platform.env.DB.prepare("DELETE FROM oauth_resource WHERE id = ?")
          .bind(dynResourceId)
          .run();
      }
    } finally {
      if (clientId) {
        await platform.env.DB.prepare("DELETE FROM oauth_client WHERE client_id = ?")
          .bind(clientId)
          .run();
      }
      if (ownerId) {
        await platform.env.DB.prepare("DELETE FROM user WHERE id = ?").bind(ownerId).run();
      }
      await platform.env.DB.prepare("DELETE FROM audit_log").run();
      await platform.dispose();
    }
  });
});
