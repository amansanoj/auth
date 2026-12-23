# Backup and Recovery

## D1 Backups

Cloudflare D1 includes Time Travel point-in-time recovery (7 days on Free tier). For additional off-site snapshots, export via `wrangler d1 export auth-db --remote --output=backup.sql` and store encrypted in private storage (never in GitHub).

## Secret & Signing Key Implications

- `BETTER_AUTH_SECRET` encrypts session signatures and JWKS private keys in the `jwks` table.
- If `BETTER_AUTH_SECRET` is lost or rotated without re-encrypting `jwks`, existing sessions and JWKS signing keys become unreadable; clearing `jwks` forces new signing keys to be generated, invalidating previously issued JWTs once old public keys leave JWKS.
- Restoring `auth-db` alone without `BETTER_AUTH_SECRET` will not decrypt existing `jwks` private keys.
