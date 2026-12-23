---
title: MCP authorization
description: Resource-bound tokens, RFC 9728 metadata, and client compatibility.
---

Use Auth as the authorization server for a remote Model Context Protocol (MCP) server. The example resource is `https://parts.amansanoj.com/mcp`.

## Resource boundaries

- **Auth** authenticates the user, presents consent, and issues resource-bound RFC 9068 JWT access tokens (`aud = resource`).
- **Parts (resource server)** serves RFC 9728 `/.well-known/oauth-protected-resource`, validates JWT signatures against Auth's JWKS, verifies `iss`, `aud`, `exp`, and `scope`, and enforces resource ownership.

## Client registration

| Client type | Status | Notes |
| --- | --- | --- |
| Pre-registered confidential client | Configured | `client_secret_basic` + PKCE `S256` |
| Pre-registered public client | Supported | `token_endpoint_auth_method: "none"` + PKCE `S256` |
| Dynamic client registration (DCR) | Disabled | Disabled (`allowDynamicClientRegistration: false`) to prevent unauthenticated client spam |
| Client ID metadata documents (CIMD) | Not enabled | Register each client in advance |
