---
title: Troubleshooting
description: Diagnose sign-in, email delivery and authorization failures.
---

## Sign-in fails

Check that the browser is on the configured Auth origin and accepts first-party cookies. When prompted for a second factor, use a fresh authenticator code or an unused recovery code.

## Email delivery

Auth uses Cloudflare Email Sending. When the account is restricted to verified destinations, each recipient must be verified in Cloudflare before delivery. Sender verification alone does not authorize a destination.

If a registration already exists, [request another verification email](/verify-email) after confirming delivery settings. Use the latest link and keep the account intact.

## Worker CPU limits

Check the Worker invocation outcome and CPU metrics for the failing request. Password hashing can be expensive. Compare measured usage with the current plan limit before considering an upgrade. Keep password protection enabled.

## Invalid consent request

Restart authorization from the relying application to obtain a fresh signed query. Check the registered redirect URI and resource if the issue persists.
