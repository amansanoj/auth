# Agent Instructions (`amansanoj/auth`)

- **Runtime:** Cloudflare Workers + Hono + Cloudflare D1 + Drizzle ORM + Better Auth `1.7.31`.
- **Package Manager:** Always use `bun`. Commit `bun.lock`. Never add `package-lock.json` or `yarn.lock`.
- **No Social Auth:** Never add Google, GitHub, Apple, Microsoft, Discord, or any external social login provider.
- **Per-Request Auth:** Instantiate `createAuth(env, request)` per request; never instantiate globally with a D1 binding.
- **Design System:** Use `@amansanoj/brand` (`globals.css`), `simple-icons` for third-party brand icons (GitHub, etc.), and `@phosphor-icons/react` for all UI icons. Follow WCAG 2.2 AA/AAA contrast rules.
- **Verification:** Run `bun run typecheck && bun run lint && bun test && bun run build` before committing.
