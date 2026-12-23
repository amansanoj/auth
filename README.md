# ![Auth](https://studio.amansanoj.com/amansanoj/auth?format=banner)

[Auth](https://auth.amansanoj.com) manages identity and access for Aman Sanoj’s products. It supports passkeys, verified email and password, TOTP, recovery codes, session management and consent. Applications use authorization code flow with PKCE, OpenID Connect and resource-bound access tokens for remote MCP.

The service runs Better Auth and Hono on Cloudflare Workers with D1, Drizzle and Cloudflare Email Sending. The React client and Fumadocs pages share the [Brand](https://brand.amansanoj.com) design system.

## Local development

Use Bun 1.5.0 and Node.js 24. From the repository root, prepare a local D1 database and build the static client.

```sh
bun install --frozen-lockfile
test -e .dev.vars || cp .env.example .dev.vars
test -e .dev.vars.e2e || touch .dev.vars.e2e
bun run db:migrate:local
bun run build
bunx wrangler dev --local --port 8787
```

Open `http://localhost:8787` to exercise the complete app. Keep real credentials and production data out of development. For UI work, run `bun run dev` in a second terminal. Vite proxies API requests to Wrangler, but use the Worker origin for sign-in, passkeys and redirects. Rebuild after client changes to update the Worker’s assets.

## Verification

Start with an isolated local database without a registered owner. Tests create synthetic accounts and expect the initial owner registration to be available. An empty `.dev.vars.e2e` keeps local overrides from replacing the test Worker’s origin on port 8799.

```sh
bun run docs:build
bun run typecheck
bun run lint
bun test --timeout 60000
bun run build
bunx wrangler deploy --dry-run --outdir dist/worker
bunx playwright install chromium --with-deps --only-shell
bun scripts/preview-emails.ts
bun tests/email-browser.ts
bun run test:e2e
bun audit --production
bun audit
```

The preview script renders synthetic HTML, text and mobile and desktop screenshots under `dist/email-previews` without sending messages. Pass `--assets` to regenerate email PNGs from Brand’s monogram. Chromium previews cannot establish native mail client compatibility.

## Documentation

- [Product and integration guides](https://auth.amansanoj.com/docs)
- [Architecture](docs/architecture.md) and [threat model](docs/threat-model.md)
- [Integration contract](docs/integration-contract.md) and [Parts handoff](docs/parts-handoff.md)
- [Deployment and rollback](docs/deployment.md)
- [Backup and recovery](docs/backup-and-recovery.md)
- [Security policy](SECURITY.md)
