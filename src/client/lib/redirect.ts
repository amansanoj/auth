export function sanitizeInternalRedirect(
  target: string | null | undefined,
  fallback = "/",
): string {
  if (!target) return fallback;
  if (!target.startsWith("/")) return fallback;
  if (target.startsWith("//") || target.startsWith("/\\")) return fallback;
  if (/[\r\n\t\0]/.test(target)) return fallback;
  try {
    const parsed = new URL(target, window.location.origin);
    return parsed.origin === window.location.origin ? target : fallback;
  } catch {
    return fallback;
  }
}
