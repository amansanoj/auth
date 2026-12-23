---
title: OAuth and OpenID Connect
description: Discovery metadata, grants, scopes, and consent verification.
---

Auth operates as an OAuth 2.1 and OpenID Connect Core 1.0 provider using `@better-auth/oauth-provider`.

## Canonical Endpoints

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

## Consent Verification

The `/consent` interface retrieves client identity, scopes, and target resources from `/api/oauth/consent-context`, which verifies the HMAC signature and expiration of the signed OAuth query via `verifyOAuthQueryParams`.
