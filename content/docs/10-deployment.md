---
title: Deployment
description: Cloudflare Workers, D1 migrations, secrets, and Git integration.
---

Auth deploys via Cloudflare's native Git integration on `main`.

## Infrastructure

- **Worker:** `auth` (`auth.amansanoj.com`)
- **Database:** Cloudflare D1 (`auth-db`)
- **Transactional email:** Cloudflare Email Sending (`EMAIL` binding) using structured sender `Auth <auth@mail.amansanoj.com>` (`EMAIL_FROM_ADDRESS` and `EMAIL_FROM_NAME` in `wrangler.jsonc`)
- **Build:** Install with `bun install --frozen-lockfile`, migrate an isolated local D1 database, run the CI checks and produce assets with `bun run build`.
- **Deploy command:** `bunx wrangler deploy`

## Required secrets

- `BETTER_AUTH_SECRET` — Protects session signatures and encrypted signing keys.
- `OWNER_BOOTSTRAP_EMAIL` — Used only during initial owner bootstrap before an admin exists.
