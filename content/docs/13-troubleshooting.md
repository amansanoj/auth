---
title: Troubleshooting
description: Common operational issues, Free-tier CPU limits, and email delivery.
---

Diagnosing runtime, email, and OAuth integration issues.

## Cloudflare Workers Free-Tier CPU (`Error 1104`)

Cloudflare Workers Free enforces a 10ms CPU limit per invocation. While warm metadata and session checks complete well under 10ms, `scrypt` password hashing or cold isolate initialization can occasionally exceed 10ms under bursty traffic. If `1104` errors occur during password sign-in/sign-up, consider Workers Paid or passkey-first authentication.

## Transactional Email Delivery

Cloudflare's `send_email` binding on the Free plan is restricted to verified destination addresses (`E_RECIPIENT_PLAN_RESTRICTED` for arbitrary external recipients). For non-owner accounts, configure `RESEND_API_KEY` or upgrade to Workers Paid.

## Invalid Consent Request

If `/consent` reports an invalid or expired authorization request, restart the OAuth flow from the relying application so Auth issues a fresh signed query.
