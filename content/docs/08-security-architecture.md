---
title: Security architecture
description: CSRF protection, step-up authentication, headers, and rate limits.
---

Auth checks browser origins, validates sessions against D1 and requires recent authentication for sensitive operations.

## Controls

- **Three-tier authorization:** `user`, `admin`, and `superadmin`. Only `superadmin` can manage privileged roles, modify runtime platform settings, or demote/suspend/delete admins. Final active `superadmin` protection is enforced server-side. Session impersonation is disabled.
- **Same-origin CSRF:** State-changing cookie-authenticated requests require an `Origin` matching `AUTH_BASE_URL` and `Sec-Fetch-Site: same-origin` (sibling subdomains are rejected).
- **Step-up authentication:** Password change, email change, passkey deletion, MFA changes, account deletion, and administrative mutations require a recently authenticated session (configurable in Platform Settings, default 10 minutes).
- **Upload security:** Profile pictures are validated by magic-byte headers (PNG, JPEG, WebP only; SVG/HTML/scripts rejected; max 1 MB) and stored in Cloudflare R2 (`auth-avatars`).
- **Immutable audit log:** All administrative lifecycle, client, resource, invitation, and settings mutations are recorded in `audit_log` without edit or delete endpoints.
- **Content Security Policy:** `script-src 'self'` (no `'unsafe-inline'`), `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
- **Rate limiting:** Cloudflare `AUTH_RATE_LIMIT` (30 req/60s) and `TOKEN_RATE_LIMIT` (60 req/60s) protect auth, token, and admin routes (best-effort per Cloudflare edge PoP).
