import { oauthProvider } from "@better-auth/oauth-provider";
import { passkey } from "@better-auth/passkey";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { admin, jwt, twoFactor } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import {
  account,
  passkey as passkeyTable,
  session as sessionTable,
  user as userTable,
} from "../db/schema";
import type { Env } from "../env";
import { EMAIL_LINK_TTL_SECONDS, emailMessage, sendTransactionalEmail } from "./email";
import { getPlatformSettings, loadActiveResourceScopes } from "./platform-settings";
import { isAdminRole, isLastActiveSuperadmin } from "./rbac";
import { REAUTH_WINDOW_SECONDS, isRecentlyAuthenticated } from "./reauth";
import { consumeInvitation, evaluateRegistration } from "./registration-policy";
import {
  isPasswordBreached,
  normalizeEmail,
  validatePasswordPolicy,
  verifySameOriginCsrf,
} from "./security";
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

const STEP_UP_PROTECTED_PATHS = new Set([
  "/change-password",
  "/change-email",
  "/delete-user",
  "/passkey/delete-passkey",
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
]);

function extractSessionTokenFromCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (
      trimmed.startsWith("better-auth.session_token=") ||
      trimmed.startsWith("__Secure-better-auth.session_token=")
    ) {
      const raw = trimmed.slice(trimmed.indexOf("=") + 1);
      // Better Auth signs cookie values as `<token>.<sig>`; token in DB is the part before `.`
      return decodeURIComponent(raw).split(".")[0] ?? null;
    }
  }
  return null;
}

export interface AuthRuntimeConfig {
  scopes?: string[];
  sessionTtlSeconds?: number;
  reauthWindowSeconds?: number;
  skipRegistrationPolicy?: boolean;
}

export async function createRuntimeAuth(
  env: Env,
  request?: Request,
  waitUntil?: (task: Promise<unknown>) => void,
  extra?: Partial<AuthRuntimeConfig>,
) {
  const db = drizzle(env.DB, { schema });
  const [settings, activeScopes] = await Promise.all([
    getPlatformSettings(db, env),
    loadActiveResourceScopes(db),
  ]);
  const scopes = activeScopes.length > 4 ? activeScopes : [...DEFAULT_SCOPES];
  return createAuth(env, request, waitUntil, {
    scopes,
    sessionTtlSeconds: settings.sessionTtlSeconds,
    reauthWindowSeconds: settings.reauthWindowSeconds,
    ...extra,
  });
}

export function createAuth(
  env: Env,
  request?: Request,
  waitUntil?: (task: Promise<unknown>) => void,
  runtime?: AuthRuntimeConfig,
) {
  const baseURL = env.AUTH_BASE_URL ?? "https://auth.amansanoj.com";
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required.");
  }

  const parsedBase = new URL(baseURL);
  const isSecure = parsedBase.protocol === "https:";
  const db = drizzle(env.DB, { schema });
  const reauthWindow = runtime?.reauthWindowSeconds ?? REAUTH_WINDOW_SECONDS;

  const requireAdminPrivilege = ({
    user,
  }: {
    user?: { role?: unknown } & Record<string, unknown>;
  }) => {
    return isAdminRole(user?.role);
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
      resetPasswordTokenExpiresIn: EMAIL_LINK_TTL_SECONDS,
      sendResetPassword: async ({ user, url }) => {
        await sendTransactionalEmail(env, emailMessage.reset(user.email, url));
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
      expiresIn: EMAIL_LINK_TTL_SECONDS,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }, source) => {
        await sendTransactionalEmail(env, emailMessage.verify(user.email, url, source ?? request));
      },
      afterEmailVerification: async (user) => {
        await logSecurityEvent(db, {
          userId: user.id,
          eventType: "email_verified",
          description: "Email address verified",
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
          await sendTransactionalEmail(env, emailMessage.change(user.email, url, newEmail));
          await logSecurityEvent(db, {
            userId: user.id,
            eventType: "email_change_requested",
            description: "Primary email change requested",
            ipAddress: request?.headers.get("cf-connecting-ip"),
            userAgent: request?.headers.get("user-agent"),
          });
        },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          if (await isLastActiveSuperadmin(db, user.id)) {
            throw new APIError("BAD_REQUEST", {
              message: "Cannot delete the final superadmin account.",
            });
          }
        },
      },
    },
    session: {
      expiresIn: runtime?.sessionTtlSeconds ?? 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: false,
      },
    },
    advanced: {
      backgroundTasks: waitUntil ? { handler: waitUntil } : undefined,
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
            if (runtime?.skipRegistrationPolicy) {
              return {
                data: {
                  ...user,
                  email: normalizeEmail(user.email),
                },
              };
            }
            const inviteToken = request?.headers.get("x-invite-token") ?? null;
            const decision = await evaluateRegistration(env, db, user.email, inviteToken);
            if (!decision.allowed) {
              throw new APIError("FORBIDDEN", {
                message: decision.reason ?? "Registration is not permitted.",
              });
            }
            if (decision.invitationId) {
              // Consume atomically before user insert so concurrent requests cannot both pass.
              const consumed = await consumeInvitation(db, decision.invitationId);
              if (!consumed) {
                throw new APIError("FORBIDDEN", {
                  message: "Invalid, expired, or already used invitation.",
                });
              }
            }
            return {
              data: {
                ...user,
                email: normalizeEmail(user.email),
                role: decision.role,
              },
            };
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
        // Enforce same-origin CSRF on browser-originated cookie-authenticated mutations
        if (request && request.method !== "GET" && request.method !== "HEAD") {
          const hasOrigin = request.headers.has("origin");
          const hasFetchSite = request.headers.has("sec-fetch-site");
          const isOAuthProtocolEndpoint =
            ctx.path.startsWith("/oauth2/token") ||
            ctx.path.startsWith("/oauth2/revoke") ||
            ctx.path.startsWith("/oauth2/introspect");
          if (!isOAuthProtocolEndpoint && (hasOrigin || hasFetchSite)) {
            const csrf = verifySameOriginCsrf(request, parsedBase.origin);
            if (!csrf.valid) {
              throw new APIError("FORBIDDEN", {
                message: csrf.reason ?? "Cross-origin request rejected.",
              });
            }
          }
        }

        // Block unrestricted impersonation endpoints; Auth does not allow session impersonation.
        if (ctx.path === "/admin/impersonate-user" || ctx.path === "/admin/stop-impersonating") {
          throw new APIError("FORBIDDEN", {
            message: "User impersonation is disabled.",
          });
        }

        // Guard Better Auth's built-in /admin/* endpoints against role escalation & final superadmin removal.
        if (request && ctx.path.startsWith("/admin/")) {
          const token = extractSessionTokenFromCookie(request.headers.get("cookie"));
          if (token) {
            const [sess] = await db
              .select({ userId: sessionTable.userId })
              .from(sessionTable)
              .where(eq(sessionTable.token, token))
              .limit(1);
            if (sess) {
              const [actor] = await db
                .select({ id: userTable.id, role: userTable.role })
                .from(userTable)
                .where(eq(userTable.id, sess.userId))
                .limit(1);
              const actorRole = actor?.role ?? "user";
              if (!isAdminRole(actorRole)) {
                throw new APIError("FORBIDDEN", { message: "Administrator access required." });
              }
              const body = (ctx.body ?? {}) as { userId?: string; role?: string };
              if (
                actorRole !== "superadmin" &&
                (body.role === "admin" || body.role === "superadmin")
              ) {
                throw new APIError("FORBIDDEN", {
                  message: "Only a superadmin can assign privileged roles.",
                });
              }
              if (typeof body.userId === "string") {
                const [target] = await db
                  .select({ id: userTable.id, role: userTable.role })
                  .from(userTable)
                  .where(eq(userTable.id, body.userId))
                  .limit(1);
                if (target && actorRole !== "superadmin" && target.role === "superadmin") {
                  throw new APIError("FORBIDDEN", {
                    message: "Only a superadmin can manage a superadmin account.",
                  });
                }
                if (
                  target &&
                  (ctx.path === "/admin/ban-user" ||
                    ctx.path === "/admin/remove-user" ||
                    (ctx.path === "/admin/set-role" && body.role !== "superadmin")) &&
                  (await isLastActiveSuperadmin(db, target.id))
                ) {
                  throw new APIError("BAD_REQUEST", {
                    message: "Cannot modify or remove the final superadmin account.",
                  });
                }
              }
            }
          }
        }

        // Enforce recent authentication + last-method guard on direct plugin endpoint calls
        if (request && STEP_UP_PROTECTED_PATHS.has(ctx.path)) {
          const token = extractSessionTokenFromCookie(request.headers.get("cookie"));
          if (token) {
            const [sess] = await db
              .select({
                id: sessionTable.id,
                userId: sessionTable.userId,
                createdAt: sessionTable.createdAt,
                updatedAt: sessionTable.updatedAt,
              })
              .from(sessionTable)
              .where(eq(sessionTable.token, token))
              .limit(1);
            if (sess && !isRecentlyAuthenticated(sess, reauthWindow)) {
              throw new APIError("FORBIDDEN", {
                message: "Recent authentication required for this security operation.",
              });
            }
            if (sess && ctx.path === "/passkey/delete-passkey") {
              const [passkeys, accounts] = await Promise.all([
                db
                  .select({ id: passkeyTable.id })
                  .from(passkeyTable)
                  .where(eq(passkeyTable.userId, sess.userId)),
                db
                  .select({ providerId: account.providerId, password: account.password })
                  .from(account)
                  .where(eq(account.userId, sess.userId)),
              ]);
              const hasPassword = accounts.some(
                (a) => a.providerId === "credential" && Boolean(a.password),
              );
              if (!hasPassword && passkeys.length <= 1) {
                throw new APIError("BAD_REQUEST", {
                  message:
                    "Cannot remove your final passkey without a password credential configured.",
                });
              }
            }
          }
        }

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
        if (ctx.path === "/passkey/generate-register-options" && ctx.query && "name" in ctx.query) {
          (ctx.query as Record<string, unknown>).name = undefined;
        }
      }),
    },
    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["admin", "superadmin"],
        ac: createAccessControl(defaultStatements),
        roles: {
          user: createAccessControl(defaultStatements).newRole({}),
          admin: adminAc,
          superadmin: adminAc,
        },
      }),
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
        rpName: "Aman Sanoj",
        origin: parsedBase.origin,
      }),
      oauthProvider({
        loginPage: "/sign-in",
        consentPage: "/consent",
        scopes: runtime?.scopes?.length ? runtime.scopes : [...DEFAULT_SCOPES],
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
