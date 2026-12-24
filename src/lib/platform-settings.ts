import { eq, isNull, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { z } from "zod";
import type * as schema from "../db/schema";
import { oauthResource, platformSetting } from "../db/schema";
import type { Env } from "../env";
import { oauthList } from "./oauth-list";

export const BASE_OIDC_SCOPES = ["openid", "profile", "email", "offline_access"] as const;

export type EffectiveRegistrationPolicy = "closed" | "invite_only" | "public";

export interface PlatformSettings {
  registrationPolicy: EffectiveRegistrationPolicy;
  sessionTtlSeconds: number;
  reauthWindowSeconds: number;
  defaultAccessTokenTtl: number;
  requireMfaForAdmins: boolean;
}

export const platformSettingsPatchSchema = z.object({
  registrationPolicy: z.enum(["closed", "invite_only", "public"]).optional(),
  sessionTtlSeconds: z.number().int().min(3600).max(2592000).optional(),
  reauthWindowSeconds: z.number().int().min(60).max(3600).optional(),
  defaultAccessTokenTtl: z.number().int().min(60).max(3600).optional(),
  requireMfaForAdmins: z.boolean().optional(),
});

function envFallbackRegistrationPolicy(env: Env): EffectiveRegistrationPolicy {
  const raw = (env.REGISTRATION_POLICY ?? "owner_only").trim().toLowerCase();
  if (raw === "public") return "public";
  if (raw === "invite_only") return "invite_only";
  return "closed";
}

export async function getPlatformSettings(
  db: DrizzleD1Database<typeof schema>,
  env: Env,
): Promise<PlatformSettings> {
  const defaults: PlatformSettings = {
    registrationPolicy: envFallbackRegistrationPolicy(env),
    sessionTtlSeconds: 60 * 60 * 24 * 7,
    reauthWindowSeconds: 600,
    defaultAccessTokenTtl: 900,
    requireMfaForAdmins: false,
  };

  try {
    const rows = await db.select().from(platformSetting);
    const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));

    const reg = map.get("registrationPolicy");
    if (reg === "closed" || reg === "invite_only" || reg === "public") {
      defaults.registrationPolicy = reg;
    }

    const sessionTtl = map.get("sessionTtlSeconds");
    if (typeof sessionTtl === "number" && sessionTtl >= 3600 && sessionTtl <= 2592000) {
      defaults.sessionTtlSeconds = sessionTtl;
    }

    const reauthWin = map.get("reauthWindowSeconds");
    if (typeof reauthWin === "number" && reauthWin >= 60 && reauthWin <= 3600) {
      defaults.reauthWindowSeconds = reauthWin;
    }

    const tokenTtl = map.get("defaultAccessTokenTtl");
    if (typeof tokenTtl === "number" && tokenTtl >= 60 && tokenTtl <= 3600) {
      defaults.defaultAccessTokenTtl = tokenTtl;
    }

    const mfaAdmins = map.get("requireMfaForAdmins");
    if (typeof mfaAdmins === "boolean") {
      defaults.requireMfaForAdmins = mfaAdmins;
    }
  } catch {
    // Graceful fallback during pre-migration startup
  }

  return defaults;
}

export async function updatePlatformSettings(
  db: DrizzleD1Database<typeof schema>,
  patch: z.infer<typeof platformSettingsPatchSchema>,
  actorId: string,
): Promise<void> {
  const now = new Date();
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  for (const [key, value] of entries) {
    await db
      .insert(platformSetting)
      .values({
        key,
        value,
        updatedAt: now,
        updatedBy: actorId,
      })
      .onConflictDoUpdate({
        target: platformSetting.key,
        set: {
          value,
          updatedAt: now,
          updatedBy: actorId,
        },
      });
  }
}

export async function loadActiveResourceScopes(
  db: DrizzleD1Database<typeof schema>,
): Promise<string[]> {
  const scopes = new Set<string>(BASE_OIDC_SCOPES);
  try {
    const rows = await db
      .select({ allowedScopes: oauthResource.allowedScopes })
      .from(oauthResource)
      .where(or(eq(oauthResource.disabled, false), isNull(oauthResource.disabled)));
    for (const row of rows) {
      for (const s of oauthList(row.allowedScopes)) {
        if (s) scopes.add(s);
      }
    }
  } catch {
    // Pre-migration fallback
  }
  return [...scopes];
}
