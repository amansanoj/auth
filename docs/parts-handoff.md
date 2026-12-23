# Parts Integration Handoff

This document defines how **Parts** (`https://parts.amansanoj.com`) and its remote MCP server (`https://parts.amansanoj.com/mcp`) integrate with **Auth** (`https://auth.amansanoj.com`).

## Pre-configured Resource

Auth seeds the following protected resource in `oauth_resource`:

- **Resource Identifier:** `https://parts.amansanoj.com/mcp`
- **Allowed Scopes:** `inventory:read`, `inventory:write`, `stock:read`, `stock:write`, `projects:read`, `projects:write`, `shopping:read`, `shopping:write`

## Required Environment Variables in Parts

```env
AUTH_ISSUER=https://auth.amansanoj.com
AUTH_JWKS_URL=https://auth.amansanoj.com/api/auth/jwks
AUTH_CLIENT_ID=<registered-in-auth-admin>
AUTH_CLIENT_SECRET=<stored-as-cloudflare-secret-if-confidential>
PARTS_MCP_RESOURCE=https://parts.amansanoj.com/mcp
```

## Client Registration Procedure

Once Parts implements its exact OAuth callback URL (e.g. `https://parts.amansanoj.com/api/auth/callback`):

1. Sign in to `https://auth.amansanoj.com/admin` as the owner.
2. Register a **Confidential** client for the Parts web app with its exact callback URI and `openid profile email offline_access` scopes.
3. Register a **Public** (or Confidential) client for MCP clients as needed, linked to resource `https://parts.amansanoj.com/mcp`.

## Protected Resource Metadata (RFC 9728)

Parts must serve `https://parts.amansanoj.com/.well-known/oauth-protected-resource`:

```json
{
  "resource": "https://parts.amansanoj.com/mcp",
  "authorization_servers": ["https://auth.amansanoj.com"],
  "scopes_supported": [
    "inventory:read",
    "inventory:write",
    "stock:read",
    "stock:write",
    "projects:read",
    "projects:write",
    "shopping:read",
    "shopping:write"
  ],
  "bearer_methods_supported": ["header"]
}
```

## Token & Ownership Enforcement in Parts

1. Validate Bearer JWTs against `https://auth.amansanoj.com/api/auth/jwks` with `issuer: "https://auth.amansanoj.com"` and `audience: "https://parts.amansanoj.com/mcp"`.
2. Map `payload.sub` (opaque Auth user ID) to Parts user records — never use `email` as a primary key.
3. Enforce required scopes (`inventory:read` vs `inventory:write`) and resource ownership inside Parts.
