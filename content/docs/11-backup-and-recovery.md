---
title: Backup and recovery
description: D1 snapshots, JWKS key implications, and secret rotation.
---

Identity database backups are sensitive and must never be stored in public repositories.

## D1 Backups

- Cloudflare D1 provides 7-day Time Travel recovery on the Free tier.
- Manual encrypted off-site exports: `bunx wrangler d1 export auth-db --remote --output=backup.sql`.

## Secret & Signing Key Recovery

- `BETTER_AUTH_SECRET` encrypts private signing keys stored in the `jwks` table.
- Restoring `auth-db` without the matching `BETTER_AUTH_SECRET` renders existing `jwks` private keys unreadable.
- If `BETTER_AUTH_SECRET` is lost, clearing `jwks` forces new Ed25519 keys to be generated; previously issued JWTs become invalid once old public keys leave JWKS.
