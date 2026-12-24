---
title: Application integration
description: Integrating first-party web apps and backends with Auth.
---

Relying applications authenticate users via OAuth 2.1 Authorization Code + PKCE (`S256`) and establish their own independent server-side session cookies.

## Registration contract

1. Register the application in `https://auth.amansanoj.com/admin/clients` as a **Confidential** client (for server-side web apps) or **Public** client (for SPAs/CLIs).
2. Provide exact HTTPS `redirect_uris` (no wildcards or fragments).
3. Map the returned `sub` claim (opaque Auth user ID) as the user's immutable primary key in your application—never use `email` as a permanent identifier.
4. When `profile` scope is granted, Auth includes `name` and `picture` (when the user has uploaded a profile picture) in UserInfo and ID token claims.

## Validate resource access tokens

For JWT access tokens, use a fixed audience from the resource server configuration. Verify the signature and required claims before checking the granted scopes and resource ownership. This example covers the signature and claims only.

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";

const JWKS = createRemoteJWKSet(new URL("https://auth.amansanoj.com/api/auth/jwks"));

export async function verifyAccessToken(token: string, expectedAudience: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: "https://auth.amansanoj.com",
    audience: expectedAudience,
    requiredClaims: ["sub", "exp", "scope"],
  });
  return payload;
}
```
