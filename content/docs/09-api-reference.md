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

- `GET /api/account/overview` — Profile, avatar URL, authentication methods, counts, and reauth status.
- `POST /api/account/avatar`, `DELETE /api/account/avatar` — Upload (PNG/JPEG/WebP, max 1 MB) or remove profile picture in R2.
- `GET /api/avatars/:userId/:filename` — Public immutable delivery of stored profile pictures.
- `POST /api/account/reauth` — Step-up password verification.
- `GET /api/account/sessions`, `DELETE /api/account/sessions/:id`, `POST /api/account/sessions/revoke-others`
- `POST /api/account/passkeys/:id/rename`, `DELETE /api/account/passkeys/:id`
- `GET /api/account/grants`, `DELETE /api/account/grants/:clientId`
- `GET /api/account/activity`, `GET /api/account/export`

## Administrator endpoints

Require `role === "admin"` or `role === "superadmin"` plus recent authentication for mutations (`PATCH /api/admin/settings` and privileged role changes require `superadmin`):

- `GET /api/admin/overview`, `GET /api/admin/policy`
- `GET /api/admin/users`, `POST /api/admin/users`, `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id`, `DELETE /api/admin/users/:id`
- `POST /api/admin/users/:id/suspend`, `POST /api/admin/users/:id/restore`, `POST /api/admin/users/:id/revoke-sessions`, `DELETE /api/admin/users/:id/sessions/:sessionId`, `DELETE /api/admin/users/:id/grants/:clientId`, `POST /api/admin/users/:id/reset-mfa`, `POST /api/admin/users/:id/revoke-passkeys`, `DELETE /api/admin/users/:id/avatar`, `POST /api/admin/users/:id/send-verification`, `POST /api/admin/users/:id/send-password-reset`, `GET /api/admin/users/:id/export`
- `GET /api/admin/clients`, `POST /api/admin/clients`, `PATCH /api/admin/clients/:clientId`, `POST /api/admin/clients/:clientId/rotate-secret`, `POST /api/admin/clients/:clientId/revoke-grants`, `DELETE /api/admin/clients/:clientId`
- `GET /api/admin/resources`, `POST /api/admin/resources`, `PATCH /api/admin/resources/:id`, `DELETE /api/admin/resources/:id`
- `GET /api/admin/invitations`, `POST /api/admin/invitations`, `DELETE /api/admin/invitations/:id`
- `GET /api/admin/audit`, `GET /api/admin/audit/export`
- `GET /api/admin/settings`, `PATCH /api/admin/settings`
