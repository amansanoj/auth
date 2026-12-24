---
title: Backup and recovery
description: D1 snapshots, JWKS key implications, and secret rotation.
---

Identity database backups are sensitive and must never be stored in public repositories.

## D1 backups

- Check the retention window for the current D1 plan before relying on Time Travel.
- A Wrangler SQL export contains plaintext sensitive data. Export only to restricted storage, encrypt it before transfer and verify restoration in isolation.

## Recover signing keys

- `BETTER_AUTH_SECRET` encrypts private signing keys stored in the `jwks` table.
- Restoring the database without the matching `BETTER_AUTH_SECRET` renders existing `jwks` private keys unreadable.
- Preserve the existing keys. Coordinate any emergency rotation with every relying application to avoid unexpected token failures.
