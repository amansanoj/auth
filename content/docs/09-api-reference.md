---
title: API reference
description: Account, administrative, health, and policy endpoints.
---

Custom Worker endpoints supplement Better Auth's `/api/auth/*` surface.

## Public Endpoints

- `GET /health` — Service health check (`{ status: "ok", service: "auth", timestamp }`).
- `GET /api/policy` — Returns `{ registrationPolicy, ownerBootstrapAvailable }`.
- `GET /api/oauth/consent-context` — Verifies signed OAuth query parameters and returns client metadata.

## Authenticated Account Endpoints (`/api/account/*`)

- `GET /api/account/overview` — Profile, authentication methods, counts, and reauth status.
- `POST /api/account/reauth` — Step-up password verification.
- `GET /api/account/sessions`, `DELETE /api/account/sessions/:id`, `POST /api/account/sessions/revoke-others`
- `POST /api/account/passkeys/:id/rename`, `DELETE /api/account/passkeys/:id`
- `GET /api/account/grants`, `DELETE /api/account/grants/:clientId`
- `GET /api/account/activity`, `GET /api/account/export`

## Administrator Endpoints (`/api/admin/*`)

Require `role === "admin"` plus recent authentication for mutations:

- `GET / POST / PATCH / DELETE /api/admin/clients`
- `POST /api/admin/clients/:clientId/rotate-secret`
- `GET / POST / DELETE /api/admin/resources`
- `GET / POST / DELETE /api/admin/invitations`
