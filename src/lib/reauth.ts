import type { Session } from "better-auth";

export const REAUTH_WINDOW_SECONDS = 10 * 60; // 10 minutes

export function isRecentlyAuthenticated(
  session: Pick<Session, "createdAt" | "updatedAt">,
  maxAgeSeconds = REAUTH_WINDOW_SECONDS,
): boolean {
  const authTime = new Date(session.createdAt).getTime();
  if (Number.isNaN(authTime)) return false;
  return Date.now() - authTime <= maxAgeSeconds * 1000;
}

export function getReauthRemainingSeconds(
  session: Pick<Session, "createdAt">,
  maxAgeSeconds = REAUTH_WINDOW_SECONDS,
): number {
  const authTime = new Date(session.createdAt).getTime();
  if (Number.isNaN(authTime)) return 0;
  const elapsed = Math.floor((Date.now() - authTime) / 1000);
  return Math.max(0, maxAgeSeconds - elapsed);
}
