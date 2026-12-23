---
title: Sessions and token lifecycle
description: Cookie attributes, refresh token rotation, and revocation semantics.
---

Review [Sessions](/sessions) to sign out a lost device. Review [Applications](/applications) to disconnect an integration. These actions affect different credentials.

## Session cookies

- **Scope:** Host-only on `auth.amansanoj.com` (no `Domain` attribute).
- **Attributes:** `HttpOnly`, `Secure` (HTTPS), `SameSite=Lax`, `Path=/`.
- **Expiry:** 7 days (`updateAge: 1 day`), with database-backed validation (`cookieCache` disabled) for immediate session revocation.

## Revocation behavior

- **Session termination:** Immediately invalidates the Auth session cookie in D1. Relying application sessions remain independent until their own expiry.
- **Application disconnection:** Deletes `oauth_consent` and revokes `oauth_refresh_token` and `oauth_access_token` rows in D1.
- **Self-contained JWTs:** Offline resource servers validating JWTs via JWKS accept a token until its `exp` expires unless they additionally call `/api/auth/oauth2/introspect`.
- **Refresh token reuse:** `refreshTokenReuseInterval: 0` treats any reuse of a rotated refresh token as replay.
