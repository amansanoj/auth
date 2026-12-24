---
title: MCP authorization
description: Resource-bound tokens, RFC 9728 metadata, and client compatibility.
---

Use Auth as the authorization server for a remote Model Context Protocol (MCP) server. The example resource is `https://parts.amansanoj.com/mcp`.

## Resource boundaries

- **Auth** authenticates the user, presents consent, and issues resource-bound RFC 9068 JWT access tokens (`aud = resource`).
- **Protected resources** are registered and edited dynamically in `https://auth.amansanoj.com/admin/resources` (no Worker redeployment required). Each resource defines its identifier URI, allowed scopes, token TTL, and authorized OAuth clients.
- **The resource server** must serve RFC 9728 `/.well-known/oauth-protected-resource`, validate JWT signatures against Auth's JWKS, verify `iss`, `aud`, `exp`, and `scope`, and enforce resource ownership.

## Client registration

| Client type | Status | Notes |
| --- | --- | --- |
| Pre-registered confidential client | Supported | `client_secret_basic` + PKCE `S256` |
| Pre-registered public client | Supported | `token_endpoint_auth_method: "none"` + PKCE `S256` |
| Dynamic client registration (DCR) | Disabled | Disabled (`allowDynamicClientRegistration: false`) to prevent unauthenticated client spam |
| Client ID metadata documents (CIMD) | Not enabled | Register each client in advance |
