---
title: Security architecture
description: CSRF protection, step-up authentication, headers, and rate limits.
---

Auth checks browser origins, validates sessions against D1 and requires recent authentication for sensitive operations.

## Controls

- **Same-origin CSRF:** State-changing cookie-authenticated requests require an `Origin` matching `AUTH_BASE_URL` and `Sec-Fetch-Site: same-origin` (sibling subdomains are rejected).
- **Step-up authentication:** Password change, email change, passkey deletion, MFA changes, account deletion, and admin client mutations require a session authenticated within the last 10 minutes.
- **Content Security Policy:** `script-src 'self'` (no `'unsafe-inline'`), `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
- **Rate limiting:** Cloudflare `AUTH_RATE_LIMIT` (30 req/60s) and `TOKEN_RATE_LIMIT` (60 req/60s) protect auth, token, and admin routes (best-effort per Cloudflare edge PoP).
