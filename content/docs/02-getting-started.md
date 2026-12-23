---
title: Getting started
description: Local development setup, database migrations, and owner bootstrap.
---

Run Auth locally using Bun, Wrangler, and local Cloudflare D1.

## Prerequisites

- Bun `1.5.0` or compatible
- Cloudflare account (only required for remote deployment)

## Local setup

```bash
bun install --frozen-lockfile
test -e .dev.vars || cp .env.example .dev.vars
bun run db:migrate:local
bun run build
bunx wrangler dev --local --port 8787
```

Use `http://localhost:8787` for sign-in. Check `/health` and `/api/policy` before registering. For client development, run `bun run dev` in a second terminal. Vite proxies API traffic to the Worker. Keep authentication on the configured origin to satisfy origin checks.

> Keep local credentials in the ignored `.dev.vars` file. Use an isolated database for tests that register an initial owner.

## Owner bootstrap

Production defaults to `REGISTRATION_POLICY=owner_only`. Set `OWNER_BOOTSTRAP_EMAIL` as a Cloudflare Worker secret before registering the initial owner account. Once an `admin` user exists in D1, owner bootstrap automatically locks and cannot be replayed.
