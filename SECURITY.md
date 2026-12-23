# Security Policy

## Reporting a Vulnerability

Please report security vulnerabilities privately rather than opening a public GitHub issue.

- **Contact:** GitHub Security Advisories on `amansanoj/auth` (`https://github.com/amansanoj/auth/security/advisories/new`).
- Include reproduction steps, affected endpoints, and potential impact.

## Security Boundaries

- Auth session cookies are strictly host-only on `auth.amansanoj.com` (`HttpOnly`, `Secure`, `SameSite=Lax`).
- External social identity providers are intentionally disabled.
- OAuth 2.1 requires PKCE (`S256`) and strict redirect URI validation.
- Resource-bound access tokens are issued as RFC 9068 JWTs with explicit `aud` claims.
