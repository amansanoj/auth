# First-Party Application Integration Contract

## Endpoints

- **Canonical Issuer:** `https://auth.amansanoj.com`
- **OIDC Discovery:** `https://auth.amansanoj.com/.well-known/openid-configuration`
- **OAuth AS Metadata:** `https://auth.amansanoj.com/.well-known/oauth-authorization-server`
- **JWKS:** `https://auth.amansanoj.com/api/auth/jwks` (also `/.well-known/jwks.json`)
- **Authorization:** `https://auth.amansanoj.com/api/auth/oauth2/authorize`
- **Token:** `https://auth.amansanoj.com/api/auth/oauth2/token`
- **UserInfo:** `https://auth.amansanoj.com/api/auth/oauth2/userinfo`
- **Revocation:** `https://auth.amansanoj.com/api/auth/oauth2/revoke`
- **Introspection:** `https://auth.amansanoj.com/api/auth/oauth2/introspect`
- **End Session:** `https://auth.amansanoj.com/api/auth/oauth2/endsession`

## Supported Grants & Scopes

- **Grants:** `authorization_code` (with mandatory PKCE `S256`), `refresh_token`
- **Identity Scopes:** `openid`, `profile`, `email`, `offline_access`
- **Application Scopes:** Registered per resource (e.g. `inventory:read`, `inventory:write`, `stock:read`, `stock:write`, `projects:read`, `projects:write`, `shopping:read`, `shopping:write`)

## Token Validation (Hono / Cloudflare Worker)

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";

const JWKS = createRemoteJWKSet(new URL("https://auth.amansanoj.com/api/auth/jwks"));

export async function verifyAccessToken(token: string, expectedAudience: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: "https://auth.amansanoj.com",
    audience: expectedAudience,
  });
  return payload;
}
```

## Logout & Revocation Semantics

- Revoking an application grant in Auth invalidates its refresh tokens and opaque access tokens immediately.
- Self-contained JWT access tokens remain valid until their short `exp` expires.
- Relying applications manage their own local session cookies and should clear them on local sign-out.
