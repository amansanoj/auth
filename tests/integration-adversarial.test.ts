import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import * as schema from "../src/db/schema";
import type { Env } from "../src/env";
import {
  clearCapturedTestEmails,
  getCapturedTestEmails,
  sendTransactionalEmail,
} from "../src/lib/email";
import { createApp } from "../src/worker";

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw
    .split(/,(?=[^;]+=[^;]+)/)
    .map((part) => part.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

describe("Integration & Adversarial Security", () => {
  it("enforces registration policy, security headers, MFA recovery codes, admin RBAC, and account export", async () => {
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
      OWNER_BOOTSTRAP_EMAIL: "owner-int@example.com",
    };

    const createdUserIds: string[] = [];

    try {
      clearCapturedTestEmails();

      // 1. Health & Security Headers
      const healthRes = await app.request("http://localhost:8787/health", {}, env);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get("x-content-type-options")).toBe("nosniff");
      expect(healthRes.headers.get("x-frame-options")).toBe("DENY");
      expect(healthRes.headers.get("referrer-policy")).toBe("no-referrer");
      expect(healthRes.headers.get("content-security-policy")).toContain("default-src 'self'");

      // 2. Unapproved registration rejected under owner_only
      const blockedSignup = await app.request(
        "http://localhost:8787/api/auth/sign-up/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Attacker",
            email: "attacker@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(blockedSignup.status).toBe(403);

      // 3. Short password rejected
      const weakPw = await app.request(
        "http://localhost:8787/api/auth/sign-up/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Owner",
            email: "owner-int@example.com",
            password: "short",
          }),
        },
        env,
      );
      expect(weakPw.status).toBe(400);

      // 4. Owner registration succeeds with admin role
      const ownerSignup = await app.request(
        "http://localhost:8787/api/auth/sign-up/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Owner",
            email: "owner-int@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(ownerSignup.status).toBe(200);
      const ownerJson = (await ownerSignup.json()) as { user: { id: string; role: string } };
      createdUserIds.push(ownerJson.user.id);
      const ownerCookie = extractCookie(ownerSignup);
      expect(ownerSignup.headers.get("cache-control")).toContain("no-store");

      // 5. Unauthenticated /api/account/overview -> 401
      const unauthOverview = await app.request(
        "http://localhost:8787/api/account/overview",
        {},
        env,
      );
      expect(unauthOverview.status).toBe(401);

      // 6. Owner overview & admin access
      const overviewRes = await app.request(
        "http://localhost:8787/api/account/overview",
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(overviewRes.status).toBe(200);
      const overview = (await overviewRes.json()) as { user: { role: string } };
      expect(overview.user.role).toBe("admin");

      // 7. Enable 2FA & verify single-use recovery code
      const enableMfa = await app.request(
        "http://localhost:8787/api/auth/two-factor/enable",
        {
          method: "POST",
          headers: { "content-type": "application/json", cookie: ownerCookie },
          body: JSON.stringify({ password: "correct-horse-battery-staple-99" }),
        },
        env,
      );
      expect(enableMfa.status).toBe(200);
      const mfaData = (await enableMfa.json()) as { backupCodes: string[] };
      expect(mfaData.backupCodes.length).toBeGreaterThan(0);

      // Mark twoFactor verified in DB for test (simulating TOTP app scan + verify)
      const db = drizzle(platform.env.DB, { schema });
      await db
        .update(schema.user)
        .set({ twoFactorEnabled: true })
        .where(eq(schema.user.id, ownerJson.user.id));

      // Sign in again -> triggers twoFactorRedirect
      const signinMfa = await app.request(
        "http://localhost:8787/api/auth/sign-in/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: "owner-int@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(signinMfa.status).toBe(200);
      const signinMfaJson = (await signinMfa.json()) as { twoFactorRedirect?: boolean };
      expect(signinMfaJson.twoFactorRedirect).toBe(true);
      const mfaPendingCookie = extractCookie(signinMfa);

      // Use a recovery code once -> succeeds
      const usedCode = mfaData.backupCodes[0];
      const verifyBackup1 = await app.request(
        "http://localhost:8787/api/auth/two-factor/verify-backup-code",
        {
          method: "POST",
          headers: { "content-type": "application/json", cookie: mfaPendingCookie },
          body: JSON.stringify({ code: usedCode }),
        },
        env,
      );
      expect(verifyBackup1.status).toBe(200);

      // Replay same recovery code -> rejected!
      const signinMfa2 = await app.request(
        "http://localhost:8787/api/auth/sign-in/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: "owner-int@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      const mfaPendingCookie2 = extractCookie(signinMfa2);
      const verifyBackupReplay = await app.request(
        "http://localhost:8787/api/auth/two-factor/verify-backup-code",
        {
          method: "POST",
          headers: { "content-type": "application/json", cookie: mfaPendingCookie2 },
          body: JSON.stringify({ code: usedCode }),
        },
        env,
      );
      expect(verifyBackupReplay.ok).toBe(false);

      // 8. Export data excludes secrets
      const exportRes = await app.request(
        "http://localhost:8787/api/account/export",
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(exportRes.status).toBe(200);
      const exportText = await exportRes.text();
      expect(exportText).not.toContain("correct-horse-battery-staple-99");
      expect(exportText).not.toContain("backupCodes");

      // 9. Non-admin user cannot access /api/admin/*
      const publicEnv: Env = { ...env, REGISTRATION_POLICY: "public" };
      const userSignup = await app.request(
        "http://localhost:8787/api/auth/sign-up/email",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Regular User",
            email: "regular-int@example.com",
            password: "another-long-passphrase-1234",
          }),
        },
        publicEnv,
      );
      expect(userSignup.status).toBe(200);
      const userJson = (await userSignup.json()) as { user: { id: string } };
      createdUserIds.push(userJson.user.id);
      const userCookie = extractCookie(userSignup);

      const nonAdminReq = await app.request(
        "http://localhost:8787/api/admin/clients",
        { headers: { cookie: userCookie } },
        publicEnv,
      );
      expect(nonAdminReq.status).toBe(403);

      // 10. Social providers are NOT exposed
      const socialAttempt = await app.request(
        "http://localhost:8787/api/auth/sign-in/social",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ provider: "google" }),
        },
        env,
      );
      expect(socialAttempt.ok).toBe(false);

      // 11. Unknown API route returns 404 JSON, never HTML
      const unknownApi = await app.request("http://localhost:8787/api/unknown", {}, env);
      expect(unknownApi.status).toBe(404);
      expect(unknownApi.headers.get("content-type")).toContain("application/json");

      // 12. Tampered consent context rejected
      const tamperedConsent = await app.request(
        "http://localhost:8787/api/oauth/consent-context?client_id=fake&scope=admin",
        {},
        env,
      );
      expect(tamperedConsent.status).toBe(400);

      // 13. Sibling subdomain & missing-Origin CSRF rejected on /api/account & /api/admin
      const siblingCsrf = await app.request(
        "http://localhost:8787/api/account/sessions/revoke-others",
        {
          method: "POST",
          headers: {
            cookie: ownerCookie,
            origin: "https://parts.amansanoj.com",
            "sec-fetch-site": "same-site",
          },
        },
        env,
      );
      expect(siblingCsrf.status).toBe(403);

      const missingOriginCsrf = await app.request(
        "http://localhost:8787/api/admin/invitations",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
          },
          body: JSON.stringify({ email: "invitee@example.com" }),
        },
        env,
      );
      expect(missingOriginCsrf.status).toBe(403);

      // 14. Owner bootstrap locked once admin exists, and unverified admin exposes ownerVerificationPending
      const policyRes = await app.request("http://localhost:8787/api/policy", {}, env);
      expect(policyRes.status).toBe(200);
      const policyJson = (await policyRes.json()) as {
        ownerBootstrapAvailable: boolean;
        ownerVerificationPending: boolean;
      };
      expect(policyJson.ownerBootstrapAvailable).toBe(false);
      expect(policyJson.ownerVerificationPending).toBe(true);

      // Resending verification email for unverified owner works without deleting the account
      const resendRes = await app.request(
        "http://localhost:8787/api/auth/send-verification-email",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({
            email: "owner-int@example.com",
            callbackURL: "http://localhost:8787/verify-email",
          }),
        },
        env,
      );
      expect(resendRes.status).toBe(200);

      // 15. Final admin deletion blocked
      const deleteFinalAdmin = await app.request(
        "http://localhost:8787/api/auth/delete-user",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ password: "correct-horse-battery-staple-99" }),
        },
        env,
      );
      expect(deleteFinalAdmin.status).toBe(400);

      // 16. Concurrent invitation consumption: only 1 of 2 parallel sign-ups succeeds
      const createInviteRes = await app.request(
        "http://localhost:8787/api/admin/invitations",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ email: "concurrent-invite@example.com" }),
        },
        env,
      );
      expect(createInviteRes.status).toBe(201);
      const inviteJson = (await createInviteRes.json()) as { inviteUrl: string };
      const inviteToken = new URL(inviteJson.inviteUrl).searchParams.get("invite") ?? "";
      const inviteEnv: Env = { ...env, REGISTRATION_POLICY: "invite_only" };

      const [r1, r2] = await Promise.all([
        app.request(
          "http://localhost:8787/api/auth/sign-up/email",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-invite-token": inviteToken,
            },
            body: JSON.stringify({
              name: "Invitee One",
              email: "concurrent-invite@example.com",
              password: "correct-horse-battery-staple-99",
            }),
          },
          inviteEnv,
        ),
        app.request(
          "http://localhost:8787/api/auth/sign-up/email",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-invite-token": inviteToken,
            },
            body: JSON.stringify({
              name: "Invitee Two",
              email: "concurrent-invite@example.com",
              password: "correct-horse-battery-staple-99",
            }),
          },
          inviteEnv,
        ),
      ]);
      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 403]);
      for (const res of [r1, r2]) {
        if (res.status === 200) {
          const j = (await res.json()) as { user: { id: string } };
          createdUserIds.push(j.user.id);
        }
      }

      // 17. Email failure fails closed in production mode
      await expect(
        sendTransactionalEmail(
          { ...env, ENVIRONMENT: "production", EMAIL: undefined },
          { to: "user@example.com", subject: "Test", heading: "Test", body: "Test" },
        ),
      ).rejects.toThrow("Cloudflare EMAIL binding is not configured");

      // 18. 3-tier RBAC (admin/manager/user), last-admin protection, impersonation block, suspension, audit & settings
      const createManagerRes = await app.request(
        "http://localhost:8787/api/admin/users",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({
            name: "Operations Manager",
            email: "manager-two@example.com",
            password: "correct-horse-battery-staple-99",
            role: "manager",
          }),
        },
        env,
      );
      expect(createManagerRes.status).toBe(201);
      const managerTwo = ((await createManagerRes.json()) as { user: { id: string } }).user;
      createdUserIds.push(managerTwo.id);

      // Final admin cannot be demoted, suspended, or deleted
      const demoteOwner = await app.request(
        `http://localhost:8787/api/admin/users/${createdUserIds[0]}`,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ role: "user" }),
        },
        env,
      );
      expect(demoteOwner.status).toBe(400);

      // Sign in as Manager -> cannot elevate role, manage admins, or change platform settings
      const managerSignIn = await app.request(
        "http://localhost:8787/api/auth/sign-in/email",
        {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:8787" },
          body: JSON.stringify({
            email: "manager-two@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(managerSignIn.status).toBe(200);
      const managerCookie = (managerSignIn.headers.get("set-cookie") ?? "").split(";")[0];

      const managerEscalate = await app.request(
        `http://localhost:8787/api/admin/users/${managerTwo.id}`,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            cookie: managerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ role: "admin" }),
        },
        env,
      );
      expect(managerEscalate.status).toBe(403);

      const managerSettingsPatch = await app.request(
        "http://localhost:8787/api/admin/settings",
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            cookie: managerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ registrationPolicy: "public" }),
        },
        env,
      );
      expect(managerSettingsPatch.status).toBe(403);

      // Impersonation is strictly disabled
      const impersonateRes = await app.request(
        "http://localhost:8787/api/auth/admin/impersonate-user",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ userId: managerTwo.id }),
        },
        env,
      );
      expect(impersonateRes.status).toBe(403);

      // Admin suspends Manager -> Manager cannot sign in
      const suspendRes = await app.request(
        `http://localhost:8787/api/admin/users/${managerTwo.id}/suspend`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: ownerCookie,
            origin: "http://localhost:8787",
          },
          body: JSON.stringify({ reason: "Policy test" }),
        },
        env,
      );
      expect(suspendRes.status).toBe(200);

      const suspendedSignIn = await app.request(
        "http://localhost:8787/api/auth/sign-in/email",
        {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:8787" },
          body: JSON.stringify({
            email: "manager-two@example.com",
            password: "correct-horse-battery-staple-99",
          }),
        },
        env,
      );
      expect(suspendedSignIn.status).toBe(403);

      // Audit log contains entries and cannot be deleted
      const auditRes = await app.request(
        "http://localhost:8787/api/admin/audit",
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(auditRes.status).toBe(200);
      const auditJson = (await auditRes.json()) as { logs: { action: string }[] };
      expect(auditJson.logs.some((l) => l.action === "user.suspended")).toBe(true);

      const deleteAudit = await app.request(
        "http://localhost:8787/api/admin/audit",
        { method: "DELETE", headers: { cookie: ownerCookie, origin: "http://localhost:8787" } },
        env,
      );
      expect(deleteAudit.status).toBe(404);

      // Avatar upload (real 853x853 WebP), R2 delivery, replacement (PNG), and removal
      const webpFile = new File([readFileSync("tests/fixtures/avatar-853.webp")], "avatar.webp", {
        type: "image/webp",
      });
      const form1 = new FormData();
      form1.append("file", webpFile);
      const uploadWebp = await app.request(
        "http://localhost:8787/api/account/avatar",
        {
          method: "POST",
          headers: { cookie: ownerCookie, origin: "http://localhost:8787" },
          body: form1,
        },
        env,
      );
      expect(uploadWebp.status).toBe(200);
      const { image: webpUrl } = (await uploadWebp.json()) as { image: string };
      expect(webpUrl).toMatch(/^http:\/\/localhost:8787\/api\/avatars\/.+\.webp$/);

      const getAvatar = await app.request(webpUrl, {}, env);
      expect(getAvatar.status).toBe(200);
      expect(getAvatar.headers.get("content-type")).toBe("image/webp");
      expect(getAvatar.headers.get("x-content-type-options")).toBe("nosniff");

      // Replace with PNG and ensure old WebP key is removed
      const pngFile = new File([readFileSync("tests/fixtures/avatar.png")], "avatar.png", {
        type: "image/png",
      });
      const form2 = new FormData();
      form2.append("file", pngFile);
      const uploadPng = await app.request(
        "http://localhost:8787/api/account/avatar",
        {
          method: "POST",
          headers: { cookie: ownerCookie, origin: "http://localhost:8787" },
          body: form2,
        },
        env,
      );
      expect(uploadPng.status).toBe(200);
      const { image: pngUrl } = (await uploadPng.json()) as { image: string };
      expect(pngUrl).toMatch(/\.png$/);
      const oldAvatar = await app.request(webpUrl, {}, env);
      expect(oldAvatar.status).toBe(404);

      const delAvatar = await app.request(
        "http://localhost:8787/api/account/avatar",
        { method: "DELETE", headers: { cookie: ownerCookie, origin: "http://localhost:8787" } },
        env,
      );
      expect(delAvatar.status).toBe(200);

      // Passkey registration options use rpName "Aman Sanoj" and account email, never the device label query param
      const passkeyOptsRes = await app.request(
        "http://localhost:8787/api/auth/passkey/generate-register-options?name=iCloud+Keychain",
        { headers: { cookie: ownerCookie } },
        env,
      );
      expect(passkeyOptsRes.status).toBe(200);
      const passkeyOpts = (await passkeyOptsRes.json()) as {
        rp: { id?: string; name: string };
        user: { name: string; displayName: string };
      };
      expect(passkeyOpts.rp.name).toBe("Aman Sanoj");
      expect(passkeyOpts.user.name).toBe("owner-int@example.com");
      expect(passkeyOpts.user.name).not.toBe("iCloud Keychain");
      expect(passkeyOpts.user.displayName).not.toBe("iCloud Keychain");

      // Step-up reauth verifies password directly without creating an orphan session
      const beforeSessions = await platform.env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM session",
      ).first<{ cnt: number }>();

      const badReauth = await app.request(
        "http://localhost:8787/api/account/reauth",
        {
          method: "POST",
          headers: {
            cookie: ownerCookie,
            origin: "http://localhost:8787",
            "content-type": "application/json",
          },
          body: JSON.stringify({ password: "wrong-password-123" }),
        },
        env,
      );
      expect(badReauth.status).toBe(403);

      const goodReauth = await app.request(
        "http://localhost:8787/api/account/reauth",
        {
          method: "POST",
          headers: {
            cookie: ownerCookie,
            origin: "http://localhost:8787",
            "content-type": "application/json",
          },
          body: JSON.stringify({ password: "correct-horse-battery-staple-99" }),
        },
        env,
      );
      expect(goodReauth.status).toBe(200);
      const reauthJson = (await goodReauth.json()) as {
        ok: boolean;
        reauth: { recent: boolean };
      };
      expect(reauthJson.ok).toBe(true);
      expect(reauthJson.reauth.recent).toBe(true);

      const afterSessions = await platform.env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM session",
      ).first<{ cnt: number }>();
      expect(afterSessions?.cnt).toBe(beforeSessions?.cnt);

      void getCapturedTestEmails;
    } finally {
      for (const id of createdUserIds) {
        await platform.env.DB.prepare("DELETE FROM user WHERE id = ?").bind(id).run();
      }
      await platform.env.DB.prepare("DELETE FROM audit_log").run();
      await platform.dispose();
    }
  });
});
