# Release and rollback

Cloudflare’s native Git integration deploys the existing `auth` Worker from `amansanoj/auth` on `main`. GitHub Actions runs checks independently. A green workflow does not confirm deployment, and pushing to `main` can trigger a build before CI finishes.

## Before pushing

1. Run [local verification](../README.md#verification) against a clean local database with a frozen lockfile. Verify migrations apply twice without pending work. Inspect generated documentation, email previews and browser results. Commit all required sources and assets.
2. Review the full audit. CI blocks runtime findings at every severity and high or critical findings across all dependencies. The current development advisory [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) affects esbuild 0.18.20 under Drizzle Kit’s loader. This project uses Drizzle Kit for schema generation. Avoid serving files with that esbuild version. Recheck upstream compatibility before changing the loader.
3. Inspect pending schema changes separately. For a real migration, confirm a recoverable backup and compatibility with the previous Worker first. Apply reviewed additive changes to the existing database before deploying code that needs them. Never run remote migrations as a side effect of CI.
4. Check the existing Workers Builds project. Use Bun 1.5.0, Node.js 24 and `bun install --frozen-lockfile`. A clean build needs the documentation artifacts and an isolated migrated local D1 before tests. The following build command produces `dist/client` with application assets, search index and machine-readable documentation.

```sh
bun run docs:build && bun run typecheck && bun run lint && bun run db:migrate:local && bun test --timeout 60000 && bun run build
```

The native deploy command is `bunx wrangler deploy`. Verify the top-level configuration targets `auth.amansanoj.com`, `DB` points to `auth-db`, and `ASSETS`, `AUTH_RATE_LIMIT`, `TOKEN_RATE_LIMIT` and `EMAIL` remain bound. Keep the structured sender `Auth <auth@mail.amansanoj.com>`, verified destination restriction and owner-only registration. Preserve the existing `BETTER_AUTH_SECRET`, `OWNER_BOOTSTRAP_EMAIL` and signing keys. Never deploy the local `e2e` environment.

## Release evidence

Record the pushed SHA, Actions run, native build, previous and new deployment IDs, and the deployed commit. Check HTTPS and the expected responses at `/health`, `/api/policy`, `/.well-known/openid-configuration`, `/.well-known/jwks.json`, `/sign-in`, `/docs`, `/docs/search-index.json` and `/llms.txt`. Confirm private responses are never cached. Check the title, icons, themes, responsive layout and search. Confirm the existing owner has closed bootstrap. In a fresh browser, the owner should sign in once, complete any required second factor, refresh the dashboard and sign out. Never include tokens, cookies or personal details in release evidence.

## Free plan checks

Compare Wrangler’s compressed dry-run size with the [current Workers limits](https://developers.cloudflare.com/workers/platform/limits/). A local dry run shows packaging and binding names. Only Cloudflare provides production CPU metrics. Review CPU percentiles, exceeded-resource errors, D1 query counts and email delivery results for the deployed version. Check password hashing and verification, recovery, passkeys, MFA, sessions and token issuance individually where telemetry permits. Local request duration includes I/O and cannot establish CPU headroom. Preserve cryptographic settings. If a regression exhausts the budget, roll back, profile the expensive path and review any plan change with the owner.

## Rollback

If sign-in, token issuance or owner access regresses, stop further releases. Confirm the previous version supports the current schema and bindings. In Workers → auth → Deployments, roll back to the recorded healthy version, verify the domain and repeat the smoke checks. Reconcile `main` with a reviewed revert or forward fix so the next build preserves the recovery. Worker rollback does not rewind D1. For confirmed data damage, follow [backup and recovery](backup-and-recovery.md) and obtain explicit approval before restoring any production data.
