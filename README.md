# ![Auth](https://studio.amansanoj.com/amansanoj/auth?format=banner)

Independent identity and authorization infrastructure for the Aman Sanoj product ecosystem.

- **Production:** `https://auth.amansanoj.com`
- **Engine:** Better Auth (`1.7.31`) + `@better-auth/oauth-provider` + `@better-auth/passkey`
- **Runtime:** Cloudflare Workers + Hono + Cloudflare D1 + Drizzle ORM
- **Design System:** `@amansanoj/brand` + Phosphor Icons

## Capabilities

- **Passkey-first authentication** (WebAuthn / FIDO2, hardware security keys, conditional mediation)
- **Email & password authentication** (12–128 char passphrases, HIBP k-anonymity check, email verification, password reset)
- **TOTP MFA** with QR enrollment, manual secret, and single-use recovery codes
- **OAuth 2.1 & OpenID Connect** authorization server (Authorization Code + mandatory PKCE S256, Discovery, JWKS, UserInfo, Revocation)
- **Remote MCP Authorization** (RFC 8707 resource indicators, RFC 9068 resource-bound JWT access tokens)
- **Zero external social identity providers** — users own their identities directly within Auth

## Development

```bash
bun install
cp .env.example .dev.vars
bun run db:migrate:local
bun run dev
```

## Verification

```bash
bun run typecheck
bun run lint
bun test
bun run build
```

## Documentation

- [Architecture](docs/architecture.md)
- [Threat Model](docs/threat-model.md)
- [Integration Contract](docs/integration-contract.md)
- [Parts Handoff](docs/parts-handoff.md)
- [Deployment](docs/deployment.md)
- [Backup & Recovery](docs/backup-and-recovery.md)
- [Security Policy](SECURITY.md)
