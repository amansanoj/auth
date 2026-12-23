---
title: MCP authorization
description: Resource-bound tokens, RFC 9728 metadata, and client compatibility.
---

Auth serves as the authorization server for remote Model Context Protocol (MCP) servers such as `https://parts.amansanoj.com/mcp`.

## Architecture Boundaries

- **Auth** authenticates the user, presents consent, and issues resource-bound RFC 9068 JWT access tokens (`aud = resource`).
- **Parts (Resource Server)** serves RFC 9728 `/.well-known/oauth-protected-resource`, validates JWT signatures against Auth's JWKS, verifies `iss`, `aud`, `exp`, and `scope`, and enforces resource ownership.

## Client Compatibility Matrix

| Client Type | Status | Notes |
| --- | --- | --- |
| Pre-registered Confidential Client | Supported & Verified | `client_secret_basic` + PKCE `S256` |
| Pre-registered Public Client | Supported | `token_endpoint_auth_method: "none"` + PKCE `S256` |
| Dynamic Client Registration (DCR) | Disabled | Disabled (`allowDynamicClientRegistration: false`) to prevent unauthenticated client spam |
| Client ID Metadata Documents (CIMD) | Not Enabled | Requires SSRF-hardened DNS-pinned fetching; deferred until external MCP clients require it |
