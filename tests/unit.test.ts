import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import * as schema from "../src/db/schema";
import type { Env } from "../src/env";
import { MAX_AVATAR_BYTES, validateAvatarBytes } from "../src/lib/avatar";
import {
  DEFAULT_EMAIL_FROM_ADDRESS,
  DEFAULT_EMAIL_FROM_NAME,
  renderTransactionalEmail,
  resolveSenderConfig,
  sendTransactionalEmail,
} from "../src/lib/email";
import { platformSettingsPatchSchema } from "../src/lib/platform-settings";
import { canAssignRole, canManageUser, normalizeRole } from "../src/lib/rbac";
import { isRecentlyAuthenticated } from "../src/lib/reauth";
import { evaluateRegistration, getRegistrationPolicy } from "../src/lib/registration-policy";
import {
  isPasswordBreached,
  isSafeInternalRedirect,
  normalizeEmail,
  sanitizeInternalRedirect,
  validateExternalMetadataUrl,
  validateOAuthRedirectUri,
  validatePasswordPolicy,
  validateResourceUri,
  validateScopeName,
  verifySameOriginCsrf,
} from "../src/lib/security";

describe("Unit: security & policy validators", () => {
  it("normalizes email addresses", () => {
    expect(normalizeEmail("  User@Example.COM  ")).toBe("user@example.com");
  });

  it("prevents open redirects", () => {
    expect(isSafeInternalRedirect("/security")).toBe(true);
    expect(isSafeInternalRedirect("/consent?client_id=123")).toBe(true);
    expect(isSafeInternalRedirect("//evil.com")).toBe(false);
    expect(isSafeInternalRedirect("/\\evil.com")).toBe(false);
    expect(isSafeInternalRedirect("https://evil.com")).toBe(false);
    expect(isSafeInternalRedirect("/ok\r\n")).toBe(false);
    expect(sanitizeInternalRedirect("https://evil.com", "/")).toBe("/");
  });

  it("validates OAuth redirect URIs strictly", () => {
    expect(validateOAuthRedirectUri("https://parts.amansanoj.com/callback").valid).toBe(true);
    expect(validateOAuthRedirectUri("http://localhost:5173/callback").valid).toBe(true);
    expect(validateOAuthRedirectUri("http://127.0.0.1:8787/cb").valid).toBe(true);
    expect(validateOAuthRedirectUri("https://*.amansanoj.com/cb").valid).toBe(false);
    expect(validateOAuthRedirectUri("https://parts.amansanoj.com/cb#frag").valid).toBe(false);
    expect(validateOAuthRedirectUri("http://parts.amansanoj.com/cb").valid).toBe(false);
    expect(validateOAuthRedirectUri("https://user:pass@parts.amansanoj.com/cb").valid).toBe(false);
  });

  it("blocks SSRF metadata URLs", () => {
    expect(validateExternalMetadataUrl("https://client.example.com/meta.json").valid).toBe(true);
    expect(validateExternalMetadataUrl("http://client.example.com/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://localhost/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://127.0.0.1/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://169.254.169.254/latest/meta-data").valid).toBe(
      false,
    );
    expect(validateExternalMetadataUrl("https://10.0.0.5/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://192.168.1.1/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://[::1]/meta.json").valid).toBe(false);
    expect(validateExternalMetadataUrl("https://metadata.google.internal/").valid).toBe(false);
  });

  it("enforces password length without arbitrary composition rules", () => {
    expect(validatePasswordPolicy("short").valid).toBe(false);
    expect(validatePasswordPolicy("correct horse battery staple").valid).toBe(true);
    expect(validatePasswordPolicy("a".repeat(129)).valid).toBe(false);
  });

  it("evaluates recent authentication window", () => {
    const fresh = { createdAt: new Date(), updatedAt: new Date() };
    const stale = {
      createdAt: new Date(Date.now() - 15 * 60 * 1000),
      updatedAt: new Date(),
    };
    expect(isRecentlyAuthenticated(fresh)).toBe(true);
    expect(isRecentlyAuthenticated(stale)).toBe(false);
  });

  it("evaluates registration policies accurately", async () => {
    const platform = await getPlatformProxy<Env>({ configPath: "./wrangler.jsonc" });
    try {
      const db = drizzle(platform.env.DB, { schema });
      const baseEnv: Env = {
        ...platform.env,
        REGISTRATION_POLICY: "owner_only",
        OWNER_BOOTSTRAP_EMAIL: "owner@example.com",
        APPROVED_EMAILS: "ally@example.com",
      };

      expect(getRegistrationPolicy(baseEnv)).toBe("owner_only");
      const ownerRes = await evaluateRegistration(baseEnv, db, "OWNER@example.com");
      expect(ownerRes.allowed).toBe(true);
      expect(ownerRes.role).toBe("admin");

      const strangerRes = await evaluateRegistration(baseEnv, db, "stranger@example.com");
      expect(strangerRes.allowed).toBe(false);

      const allowEnv = { ...baseEnv, REGISTRATION_POLICY: "allowlist" };
      expect((await evaluateRegistration(allowEnv, db, "ally@example.com")).allowed).toBe(true);
      expect((await evaluateRegistration(allowEnv, db, "stranger@example.com")).allowed).toBe(
        false,
      );

      const publicEnv = { ...baseEnv, REGISTRATION_POLICY: "public" };
      const pubRes = await evaluateRegistration(publicEnv, db, "anyone@example.com");
      expect(pubRes.allowed).toBe(true);
      expect(pubRes.role).toBe("user");
    } finally {
      await platform.dispose();
    }
  });

  it("enforces strict same-origin CSRF and rejects sibling subdomains", () => {
    const expected = "https://auth.amansanoj.com";
    const okReq = new Request("https://auth.amansanoj.com/api/account/overview", {
      method: "POST",
      headers: { origin: expected, "sec-fetch-site": "same-origin" },
    });
    expect(verifySameOriginCsrf(okReq, expected).valid).toBe(true);

    const siblingReq = new Request("https://auth.amansanoj.com/api/account/overview", {
      method: "POST",
      headers: { origin: "https://parts.amansanoj.com", "sec-fetch-site": "same-site" },
    });
    expect(verifySameOriginCsrf(siblingReq, expected).valid).toBe(false);

    const missingOriginReq = new Request("https://auth.amansanoj.com/api/account/overview", {
      method: "POST",
    });
    expect(verifySameOriginCsrf(missingOriginReq, expected).valid).toBe(false);
  });

  it("handles HIBP :0 padded entries without false positives", async () => {
    const originalFetch = globalThis.fetch;
    const password = "unique-non-breached-passphrase-2026";
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const suffix = hex.slice(5);

    globalThis.fetch = (async () =>
      new Response(`${suffix}:0\nAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:5\n`, {
        status: 200,
      })) as unknown as typeof fetch;

    try {
      expect(await isPasswordBreached(password)).toBe(false);

      globalThis.fetch = (async () =>
        new Response(`${suffix}:12\n`, { status: 200 })) as unknown as typeof fetch;
      expect(await isPasswordBreached(password)).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("validates scope names and RFC 8707 resource URIs", () => {
    expect(validateScopeName("inventory:read")).toBe(true);
    expect(validateScopeName("bad scope!")).toBe(false);
    expect(validateResourceUri("https://parts.amansanoj.com/mcp").valid).toBe(true);
    expect(validateResourceUri("https://parts.amansanoj.com/mcp#frag").valid).toBe(false);
    expect(validateResourceUri("http://parts.amansanoj.com/mcp").valid).toBe(false);
  });

  it("resolves structured Cloudflare sender config and renders Brand email templates", async () => {
    const defaultSender = resolveSenderConfig({});
    expect(defaultSender).toEqual({
      email: DEFAULT_EMAIL_FROM_ADDRESS,
      name: DEFAULT_EMAIL_FROM_NAME,
    });
    expect(defaultSender.email).toBe("auth@mail.amansanoj.com");
    expect(defaultSender.name).toBe("Auth");

    const { html, text } = renderTransactionalEmail({
      to: "owner@example.com",
      subject: "Verify your Auth email address",
      heading: "Verify your email",
      body: "Confirm your email address.",
      actionLabel: "Verify email",
      actionUrl: "https://auth.amansanoj.com/verify-email?token=abc",
    });
    expect(html).toContain("#263450");
    expect(html).toContain("as-email.png");
    expect(html).toContain("Verify your email");
    expect(text).toContain("Verify email: https://auth.amansanoj.com/verify-email?token=abc");

    const sentMessages: unknown[] = [];
    await sendTransactionalEmail(
      {
        DB: {} as D1Database,
        ENVIRONMENT: "production",
        AUTH_BASE_URL: "https://auth.amansanoj.com",
        EMAIL_FROM_ADDRESS: "auth@mail.amansanoj.com",
        EMAIL_FROM_NAME: "Auth",
        EMAIL: {
          send: async (msg) => {
            sentMessages.push(msg);
            return { messageId: "test-msg-1" };
          },
        },
      },
      {
        to: "owner@example.com",
        subject: "Test",
        heading: "Test",
        body: "Body",
      },
    );
    expect(sentMessages.length).toBe(1);
    expect((sentMessages[0] as { from: { email: string; name: string } }).from).toEqual({
      email: "auth@mail.amansanoj.com",
      name: "Auth",
    });
  });

  it("validates avatar magic bytes and rejects SVG/script payloads", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
    expect(validateAvatarBytes(png)?.contentType).toBe("image/png");

    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(validateAvatarBytes(jpeg)?.contentType).toBe("image/jpeg");

    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(validateAvatarBytes(webp)?.contentType).toBe("image/webp");

    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    expect(validateAvatarBytes(svg)).toBeNull();

    const oversized = new Uint8Array(MAX_AVATAR_BYTES + 1);
    oversized.set(png);
    expect(validateAvatarBytes(oversized)).toBeNull();

    const realWebp = new Uint8Array(readFileSync("tests/fixtures/avatar-853.webp"));
    expect(validateAvatarBytes(realWebp)?.contentType).toBe("image/webp");
    const realPng = new Uint8Array(readFileSync("tests/fixtures/avatar.png"));
    expect(validateAvatarBytes(realPng)?.contentType).toBe("image/png");
    const realJpg = new Uint8Array(readFileSync("tests/fixtures/avatar.jpg"));
    expect(validateAvatarBytes(realJpg)?.contentType).toBe("image/jpeg");
  });

  it("enforces 3-tier RBAC hierarchy and bounded platform settings", () => {
    expect(normalizeRole("admin")).toBe("admin");
    expect(normalizeRole("manager")).toBe("manager");
    expect(normalizeRole("unknown")).toBe("user");

    expect(canManageUser("admin", "manager")).toBe(true);
    expect(canManageUser("manager", "admin")).toBe(false);
    expect(canManageUser("manager", "manager")).toBe(false);
    expect(canManageUser("manager", "user")).toBe(true);
    expect(canManageUser("user", "user")).toBe(false);

    expect(canAssignRole("manager", "manager")).toBe(false);
    expect(canAssignRole("manager", "admin")).toBe(false);
    expect(canAssignRole("manager", "user")).toBe(true);
    expect(canAssignRole("admin", "admin")).toBe(true);
    expect(canAssignRole("admin", "manager")).toBe(true);

    expect(
      platformSettingsPatchSchema.safeParse({ registrationPolicy: "invite_only" }).success,
    ).toBe(true);
    expect(platformSettingsPatchSchema.safeParse({ sessionTtlSeconds: 60 }).success).toBe(false);
  });
});
