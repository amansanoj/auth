# Threat Model

## Protected Assets

1. User identity records and verified email ownership.
2. Password hashes (`scrypt`), TOTP secrets, recovery codes, and WebAuthn public keys.
3. Session tokens and OAuth authorization codes / refresh tokens / access tokens.
4. JWKS private signing keys (encrypted at rest using `BETTER_AUTH_SECRET`).
5. OAuth client secrets and administrative privileges.

## Mitigations

| Threat | Mitigation |
| --- | --- |
| Account takeover / credential stuffing | Passkey-first auth, 12–128 char passphrases, HIBP k-anonymity breach check, TOTP MFA, Cloudflare distributed rate limits (`AUTH_RATE_LIMIT`) |
| Open redirects & OAuth redirect manipulation | Strict relative path sanitization (`isSafeInternalRedirect`), exact redirect URI matching without wildcards or fragments, HTTPS required (except localhost) |
| Authorization code interception / replay | Mandatory PKCE (`S256`), single-use expiring authorization codes, automatic token revocation on code replay |
| Token substitution & audience confusion | RFC 8707 resource binding (`enforcePerClientResources: true`), RFC 9068 JWT `aud` claim verified by resource servers |
| Refresh token replay | Rotating refresh tokens with `refreshTokenReuseInterval: 0` |
| Cross-subdomain cookie hijacking | Host-only session cookies on `auth.amansanoj.com` (no `Domain` attribute) |
| SSRF via client metadata | `validateExternalMetadataUrl` blocks non-HTTPS, IP literals, loopback, RFC1918, and link-local/metadata hosts |
| Unauthorized registration / privilege escalation | Server-side `databaseHooks.user.create.before` registration policy (`owner_only` default), `role` field `input: false`, admin role assigned only to `OWNER_BOOTSTRAP_EMAIL` or explicit admin invite |
| Sensitive logging & caching | `Cache-Control: no-store` on all `/api/*`, OAuth, and auth/account routes; credentials/tokens/secrets never logged or exported |
