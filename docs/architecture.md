# Auth Architecture

## Overview

Auth (`https://auth.amansanoj.com`) is the centralized identity and authorization server for the Aman Sanoj product ecosystem. It runs on Cloudflare Workers with Hono, Better Auth (`1.7.31`), Drizzle ORM, and Cloudflare D1.

## Trust Boundaries

- **Auth Session (`auth.amansanoj.com`):** Host-only cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, no `Domain` attribute). Never shared across `*.amansanoj.com` subdomains.
- **Relying Application Session (e.g., `parts.amansanoj.com`):** Established independently by the relying application after completing an OAuth 2.1 Authorization Code + PKCE flow.
- **OAuth Authorization Grant:** Consent-backed grant (`oauth_consent`) linking a user, client, scopes, and allowed resources.
- **Access Token:** Short-lived RFC 9068 JWT (when `resource` is specified) signed by Auth's JWKS keys, bound to `aud = resource`.
- **Refresh Token:** Rotating refresh token (`offline_access`) with replay detection (`refreshTokenReuseInterval: 0`).
- **ID Token:** OIDC Core JWT identifying the authenticated user (`sub`, `email`, `name`).

## Database Separation

Auth owns `auth-db` (users, credentials, passkeys, 2FA, sessions, OAuth clients, grants, tokens, JWKS, security events, invitations). Relying applications own their own databases and never query `auth-db` directly.
