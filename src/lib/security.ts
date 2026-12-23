export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

/**
 * Validates that an internal UI redirect target is a relative path on this origin
 * and cannot be abused for open redirects (rejects `//evil.com`, `https://...`, `\`, control chars).
 */
export function isSafeInternalRedirect(target: string | null | undefined): boolean {
  if (!target) return false;
  if (!target.startsWith("/")) return false;
  if (target.startsWith("//") || target.startsWith("/\\")) return false;
  if (/[\r\n\t\0]/.test(target)) return false;
  try {
    const parsed = new URL(target, "https://auth.amansanoj.com");
    return parsed.origin === "https://auth.amansanoj.com";
  } catch {
    return false;
  }
}

export function sanitizeInternalRedirect(
  target: string | null | undefined,
  fallback = "/",
): string {
  return isSafeInternalRedirect(target) ? (target as string) : fallback;
}

/**
 * Validates an OAuth redirect URI:
 * - Must be a valid URL without credentials or fragments
 * - Must not contain wildcards
 * - Must use https:, except http://localhost or http://127.0.0.1 for local development
 */
export function validateOAuthRedirectUri(uri: string): { valid: boolean; reason?: string } {
  if (!uri || uri.includes("*") || uri.includes("#")) {
    return { valid: false, reason: "Redirect URI must not contain wildcards or fragments." };
  }
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return { valid: false, reason: "Redirect URI is not a valid URL." };
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return { valid: false, reason: "Redirect URI must not contain credentials." };
  }
  if (parsed.protocol === "https:") {
    return { valid: true };
  }
  if (
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
  ) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: "Redirect URI must use HTTPS (except localhost/127.0.0.1 for local development).",
  };
}

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

/**
 * SSRF guard for externally supplied client metadata / JWKS URLs.
 * Rejects non-HTTPS, IP literals, localhost, private/link-local/metadata ranges, and credentials.
 */
export function validateExternalMetadataUrl(rawUrl: string): { valid: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, reason: "Invalid URL." };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "Metadata URL must use HTTPS." };
  }
  if (parsed.username !== "" || parsed.password !== "") {
    return { valid: false, reason: "Metadata URL must not contain credentials." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { valid: false, reason: "Local or internal hostnames are not permitted." };
  }
  // Reject IPv6 literals
  if (host.startsWith("[") || host.includes(":")) {
    return { valid: false, reason: "IPv6 literal hosts are not permitted." };
  }
  // Reject IPv4 literals (especially private/loopback/link-local)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    if (PRIVATE_IPV4_PATTERNS.some((re) => re.test(host))) {
      return { valid: false, reason: "Private or reserved IP addresses are not permitted." };
    }
    return { valid: false, reason: "IP literal hosts are not permitted." };
  }
  return { valid: true };
}

export function validatePasswordPolicy(password: string): { valid: boolean; reason?: string } {
  if (password.length < 12) {
    return { valid: false, reason: "Password must be at least 12 characters long." };
  }
  if (password.length > 128) {
    return { valid: false, reason: "Password must be at most 128 characters long." };
  }
  return { valid: true };
}

/**
 * Privacy-preserving k-anonymity breached password check via HaveIBeenPwned Pwned Passwords API.
 * Only sends the first 5 hex characters of the SHA-1 hash. Fails open on network errors so
 * external availability never blocks legitimate sign-in/sign-up.
 */
export async function isPasswordBreached(password: string): Promise<boolean> {
  try {
    const bytes = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest("SHA-1", bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const prefix = hex.slice(0, 5);
    const suffix = hex.slice(5);

    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const text = await res.text();
    return text.split("\n").some((line) => {
      const [lineSuffix, countStr] = line.trim().split(":");
      if (lineSuffix !== suffix) return false;
      const count = Number.parseInt(countStr ?? "0", 10);
      return Number.isFinite(count) && count > 0;
    });
  } catch {
    return false;
  }
}

/**
 * Strict same-origin CSRF check for cookie-authenticated state-changing endpoints.
 * Rejects missing Origin, cross-origin requests, and same-site sibling subdomains.
 */
export function verifySameOriginCsrf(
  request: Request,
  expectedOrigin: string,
): { valid: boolean; reason?: string } {
  const origin = request.headers.get("origin");
  if (!origin) {
    return { valid: false, reason: "Missing Origin header." };
  }
  if (origin !== expectedOrigin) {
    return { valid: false, reason: "Origin mismatch." };
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    return { valid: false, reason: "Cross-site or same-site subdomain request rejected." };
  }
  return { valid: true };
}

export function validateScopeName(scope: string): boolean {
  return /^[a-z0-9:_-]{1,64}$/i.test(scope);
}

export function validateResourceUri(uri: string): { valid: boolean; reason?: string } {
  if (!uri || uri.includes("#")) {
    return { valid: false, reason: "Resource URI must not contain fragments." };
  }
  try {
    const parsed = new URL(uri);
    if (parsed.username !== "" || parsed.password !== "") {
      return { valid: false, reason: "Resource URI must not contain credentials." };
    }
    if (parsed.protocol === "https:") return { valid: true };
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return { valid: true };
    }
    return { valid: false, reason: "Resource URI must use HTTPS." };
  } catch {
    return { valid: false, reason: "Resource URI must be an absolute URL." };
  }
}
