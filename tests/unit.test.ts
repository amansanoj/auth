import { describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import * as schema from "../src/db/schema";
import type { Env } from "../src/env";
import { isRecentlyAuthenticated } from "../src/lib/reauth";
import { evaluateRegistration, getRegistrationPolicy } from "../src/lib/registration-policy";
import {
  isSafeInternalRedirect,
  normalizeEmail,
  sanitizeInternalRedirect,
  validateExternalMetadataUrl,
  validateOAuthRedirectUri,
  validatePasswordPolicy,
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
});
