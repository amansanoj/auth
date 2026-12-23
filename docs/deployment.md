# Deployment

## Prerequisites

- Cloudflare account with Workers and D1 enabled
- Custom domain `auth.amansanoj.com` on Cloudflare DNS

## Initial Provisioning

```bash
bun install
bunx wrangler d1 create auth-db
# Update database_id in wrangler.jsonc
echo y | bunx wrangler d1 migrations apply auth-db --remote
openssl rand -base64 48 | bunx wrangler secret put BETTER_AUTH_SECRET
echo "your-owner-email@example.com" | bunx wrangler secret put OWNER_BOOTSTRAP_EMAIL
bun run deploy
```

## Cloudflare Native Git Integration

Connect `amansanoj/auth` (`main` branch) in the Cloudflare Workers dashboard with:

- **Install command:** `bun install --frozen-lockfile`
- **Build command:** `bun run typecheck && bun test && bun run build`
- **Deploy command:** `bunx wrangler deploy`
