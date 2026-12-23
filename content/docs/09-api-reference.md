---
title: API reference
description: Account, administrative, health, and policy endpoints.
---

Custom Worker endpoints supplement Better Auth's `/api/auth/*` surface.

## Public endpoints

- `GET /health` — Service health check (`{ status: "ok", service: "auth", timestamp }`).
- `GET /api/policy` — Returns `{ registrationPolicy, ownerBootstrapAvailable, ownerVerificationPending }`.
- `GET /api/oauth/consent-context` — Verifies signed OAuth query parameters and returns client metadata.

## Account endpoints

- `GET /api/account/overview` — Profile, authentication methods, counts, and reauth status.
- `POST /api/account/reauth` — Step-up password verification.
- `GET /api/account/sessions`, `DELETE /api/account/sessions/:id`, `POST /api/account/sessions/revoke-others`
- `POST /api/account/passkeys/:id/rename`, `DELETE /api/account/passkeys/:id`
- `GET /api/account/grants`, `DELETE /api/account/grants/:clientId`
- `GET /api/account/activity`, `GET /api/account/export`

## Administrator endpoints

Require `role === "admin"` plus recent authentication for mutations:

- `GET /api/admin/policy`
- `GET /api/admin/clients`, `POST /api/admin/clients`
- `PATCH /api/admin/clients/:clientId`, `DELETE /api/admin/clients/:clientId`
- `POST /api/admin/clients/:clientId/rotate-secret`
- `GET /api/admin/resources`, `POST /api/admin/resources`, `DELETE /api/admin/resources/:id`
- `GET /api/admin/invitations`, `POST /api/admin/invitations`, `DELETE /api/admin/invitations/:id`
