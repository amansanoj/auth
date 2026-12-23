---
title: Deployment
description: Cloudflare Workers, D1 migrations, secrets, and Git integration.
---

Auth deploys via Cloudflare's native Git integration on `main`.

## Infrastructure

- **Worker:** `auth` (`auth.amansanoj.com`)
- **Database:** Cloudflare D1 (`auth-db`)
- **Transactional Email:** Cloudflare Email Sending (`EMAIL` binding) using structured sender `Auth <auth@mail.amansanoj.com>` (`EMAIL_FROM_ADDRESS` and `EMAIL_FROM_NAME` in `wrangler.jsonc`)
- **Build pipeline:** `bun install --frozen-lockfile && bun run typecheck && bun test && bun run build`
- **Deploy command:** `bunx wrangler deploy`

## Required Secrets

- `BETTER_AUTH_SECRET` — Encrypts session signatures and JWKS private keys.
- `OWNER_BOOTSTRAP_EMAIL` — Used only during initial owner bootstrap before an admin exists.
