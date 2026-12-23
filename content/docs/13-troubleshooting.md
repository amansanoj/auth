---
title: Troubleshooting
description: Common operational issues, Free-tier CPU limits, and email delivery.
---

Diagnosing runtime, email, and OAuth integration issues.

## Cloudflare Workers Free-Tier CPU (`Error 1104`)

Cloudflare Workers Free enforces a 10ms CPU limit per invocation. While warm metadata and session checks complete well under 10ms, `scrypt` password hashing or cold isolate initialization can occasionally exceed 10ms under bursty traffic. If `1104` errors occur during password sign-in/sign-up, consider Workers Paid or passkey-first authentication.

## Transactional Email Delivery

Auth sends transactional emails through Cloudflare Email Sending (`EMAIL` binding) from `Auth <auth@mail.amansanoj.com>`. On the Workers Free plan, destination addresses must be approved in Cloudflare Email Sending. If an owner account was created before email sending was verified, use `/verify-email` to resend the verification link without recreating the account.

## Invalid Consent Request

If `/consent` reports an invalid or expired authorization request, restart the OAuth flow from the relying application so Auth issues a fresh signed query.
