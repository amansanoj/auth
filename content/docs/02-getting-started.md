---
title: Getting started
description: Local development setup, database migrations, and owner bootstrap.
---

Run Auth locally using Bun, Wrangler, and local Cloudflare D1.

## Prerequisites

- Bun `1.5.0` or compatible
- Cloudflare account (only required for remote deployment)

## Local Setup

```bash
bun install
cp .env.example .dev.vars
bun run db:migrate:local
bun run dev
```

## Owner Bootstrap

Production defaults to `REGISTRATION_POLICY=owner_only`. Set `OWNER_BOOTSTRAP_EMAIL` as a Cloudflare Worker secret before registering the initial owner account. Once an `admin` user exists in D1, owner bootstrap automatically locks and cannot be replayed.
