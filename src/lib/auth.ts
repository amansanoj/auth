import { oauthProvider } from "@better-auth/oauth-provider";
import { passkey } from "@better-auth/passkey";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { jwt, twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { account, passkey as passkeyTable } from "../db/schema";
import type { Env } from "../env";
import { sendTransactionalEmail } from "./email";
import { consumeInvitation, evaluateRegistration } from "./registration-policy";
import { isPasswordBreached, normalizeEmail, validatePasswordPolicy } from "./security";
import { logSecurityEvent } from "./security-events";

export const DEFAULT_SCOPES = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "inventory:read",
  "inventory:write",
  "stock:read",
  "stock:write",
  "projects:read",
  "projects:write",
  "shopping:read",
  "shopping:write",
] as const;

export function createAuth(env: Env, request?: Request) {
  const baseURL = env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required.");
  }

  const parsedBase = new URL(baseURL);
  const isSecure = parsedBase.protocol === "https:";
  const db = drizzle(env.DB, { schema });

  const pendingInvitations = new Map<string, string>();

  const requireAdminPrivilege = ({
    user,
  }: {
    user?: { role?: unknown } & Record<string, unknown>;
  }) => {
    return user?.role === "admin";
  };

  return betterAuth({
    appName: "Auth",
    baseURL,
    secret,
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema,
    }),
    trustedOrigins: [parsedBase.origin],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: env.ENVIRONMENT !== "test",
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendTransactionalEmail(env, {
          to: user.email,
          subject: "Reset your Auth password",
          heading: "Reset your password",
          body: "A password reset was requested for your Auth account. Use the link below to choose a new password. Existing sessions will be signed out after the reset.",
          actionLabel: "Reset password",
          actionUrl: url,
        });
        await logSecurityEvent(db, {
          userId: user.id,
          eventType: "password_reset_requested",
          description: "Password reset email requested",
          ipAddress: request?.headers.get("cf-connecting-ip"),
          userAgent: request?.headers.get("user-agent"),
        });
      },
      onPasswordReset: async ({ user }) => {
        await logSecurityEvent(db, {
          userId: user.id,
          eventType: "password_reset_completed",
          description: "Password reset completed and sessions revoked",
          ipAddress: request?.headers.get("cf-connecting-ip"),
          userAgent: request?.headers.get("user-agent"),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 3600,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) => {
        await sendTransactionalEmail(env, {
          to: user.email,
          subject: "Verify your Auth email address",
          heading: "Verify your email",
          body: "Confirm your email address to activate your Auth account and enable security-sensitive operations.",
          actionLabel: "Verify email",
          actionUrl: url,
        });
      },
      afterEmailVerification: async (user) => {
        await logSecurityEvent(db, {
          userId: user.id,
          eventType: "email_verified",
          description: `Verified email address ${user.email}`,
          ipAddress: request?.headers.get("cf-connecting-ip"),
          userAgent: request?.headers.get("user-agent"),
        });
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "user",
          input: false,
        },
      },
      changeEmail: {
        enabled: true,
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          await sendTransactionalEmail(env, {
            to: user.email,
            subject: "Confirm your Auth email change",
            heading: "Confirm email change",
            body: `A request was made to change your primary Auth email address to ${newEmail}. Confirm this change using the link below.`,
            actionLabel: "Confirm email change",
            actionUrl: url,
          });
          await logSecurityEvent(db, {
            userId: user.id,
            eventType: "email_change_requested",
            description: `Requested primary email change to ${newEmail}`,
            ipAddress: request?.headers.get("cf-connecting-ip"),
            userAgent: request?.headers.get("user-agent"),
          });
        },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          const [passkeys, accounts] = await Promise.all([
            db
              .select({ id: passkeyTable.id })
              .from(passkeyTable)
              .where(eq(passkeyTable.userId, user.id)),
            db.select({ id: account.id }).from(account).where(eq(account.userId, user.id)),
          ]);
          void passkeys;
          void accounts;
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: false,
      },
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
      useSecureCookies: isSecure,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const inviteToken = request?.headers.get("x-invite-token") ?? null;
            const decision = await evaluateRegistration(env, db, user.email, inviteToken);
            if (!decision.allowed) {
              throw new APIError("FORBIDDEN", {
                message: decision.reason ?? "Registration is not permitted.",
              });
            }
            if (decision.invitationId) {
              pendingInvitations.set(normalizeEmail(user.email), decision.invitationId);
            }
            return {
              data: {
                ...user,
                email: normalizeEmail(user.email),
                role: decision.role,
              },
            };
          },
          after: async (user) => {
            const key = normalizeEmail(user.email);
            const invitationId = pendingInvitations.get(key);
            if (invitationId) {
              pendingInvitations.delete(key);
              await consumeInvitation(db, invitationId);
            }
          },
        },
      },
      session: {
        create: {
          after: async (session) => {
            await logSecurityEvent(db, {
              userId: session.userId,
              eventType: "sign_in",
              description: "Session created",
              ipAddress: session.ipAddress ?? request?.headers.get("cf-connecting-ip"),
              userAgent: session.userAgent ?? request?.headers.get("user-agent"),
            });
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const body = ctx.body as { email?: string } | undefined;
          if (typeof body?.email === "string") {
            const inviteToken =
              ctx.headers?.get("x-invite-token") ?? request?.headers.get("x-invite-token") ?? null;
            const decision = await evaluateRegistration(env, db, body.email, inviteToken);
            if (!decision.allowed) {
              throw new APIError("FORBIDDEN", {
                message: decision.reason ?? "Registration is not permitted.",
              });
            }
          }
        }
        if (
          ctx.path === "/sign-up/email" ||
          ctx.path === "/reset-password" ||
          ctx.path === "/change-password"
        ) {
          const body = ctx.body as { password?: string; newPassword?: string } | undefined;
          const password = body?.newPassword ?? body?.password;
          if (typeof password === "string") {
            const policy = validatePasswordPolicy(password);
            if (!policy.valid) {
              throw new APIError("BAD_REQUEST", { message: policy.reason });
            }
            if (env.ENVIRONMENT !== "test") {
              const breached = await isPasswordBreached(password);
              if (breached) {
                throw new APIError("BAD_REQUEST", {
                  message:
                    "This password appears in known data breaches. Choose a unique passphrase.",
                });
              }
            }
          }
        }
      }),
    },
    plugins: [
      jwt({
        jwt: {
          issuer: parsedBase.origin,
        },
      }),
      twoFactor({
        issuer: "Auth",
        skipVerificationOnEnable: false,
      }),
      passkey({
        rpID: parsedBase.hostname,
        rpName: "Auth",
        origin: parsedBase.origin,
      }),
      oauthProvider({
        loginPage: "/sign-in",
        consentPage: "/consent",
        scopes: [...DEFAULT_SCOPES],
        resources: [
          {
            identifier: "https://parts.amansanoj.com/mcp",
            name: "Parts MCP",
            allowedScopes: [
              "inventory:read",
              "inventory:write",
              "stock:read",
              "stock:write",
              "projects:read",
              "projects:write",
              "shopping:read",
              "shopping:write",
            ],
          },
        ],
        resourceSeedMode: "insertOnly",
        resourceSeedScope: "process",
        enforcePerClientResources: true,
        refreshTokenReuseInterval: 0,
        allowDynamicClientRegistration: false,
        clientPrivileges: requireAdminPrivilege,
        resourcePrivileges: requireAdminPrivilege,
        allowInsecureRedirectUri: (url) =>
          url.hostname === "localhost" || url.hostname === "127.0.0.1",
      }),
    ],
  });
}
