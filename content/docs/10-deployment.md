---
title: Deployment
description: Cloudflare Workers, D1 migrations, secrets, and Git integration.
---

Auth deploys via Cloudflare's native Git integration on `main`.

## Infrastructure

- **Worker:** `auth` (`auth.amansanoj.com`)
- **Database:** Cloudflare D1 (`auth-db`)
- **Build pipeline:** `bun install --frozen-lockfile && bun run typecheck && bun test && bun run build`
- **Deploy command:** `bunx wrangler deploy`

## Required Secrets

- `BETTER_AUTH_SECRET` — Encrypts session signatures and JWKS private keys.
- `OWNER_BOOTSTRAP_EMAIL` — Used only during initial owner bootstrap before an admin exists.
- `RESEND_API_KEY` (optional) — Fallback transactional email provider if Cloudflare `send_email` is restricted on the Free plan.
