---
title: OAuth and OpenID Connect
description: Discovery metadata, grants, scopes, and consent verification.
---

Use the authorization code flow with PKCE (`S256`). Generate a new verifier and state for each attempt. For OpenID Connect, request `openid` and validate the returned ID token against the expected issuer, client ID and nonce.

Redirect the browser to the authorization endpoint. At your callback, verify state before exchanging the code and verifier at the token endpoint. Keep confidential client credentials on the server.

## Canonical endpoints

| Role | Endpoint |
| --- | --- |
| Issuer | `https://auth.amansanoj.com` |
| OIDC Discovery | `https://auth.amansanoj.com/.well-known/openid-configuration` |
| OAuth AS Metadata | `https://auth.amansanoj.com/.well-known/oauth-authorization-server` |
| JWKS | `https://auth.amansanoj.com/api/auth/jwks` |
| Authorization | `https://auth.amansanoj.com/api/auth/oauth2/authorize` |
| Token | `https://auth.amansanoj.com/api/auth/oauth2/token` |
| UserInfo | `https://auth.amansanoj.com/api/auth/oauth2/userinfo` |
| Revocation | `https://auth.amansanoj.com/api/auth/oauth2/revoke` |
| Introspection | `https://auth.amansanoj.com/api/auth/oauth2/introspect` |

## Consent verification

The `/consent` interface retrieves client identity, scopes, and target resources from `/api/oauth/consent-context`, which verifies the HMAC signature and expiration of the signed OAuth query via `verifyOAuthQueryParams`.
