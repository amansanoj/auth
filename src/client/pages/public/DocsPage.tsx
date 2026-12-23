import { Link } from "react-router-dom";
import { BrandMark } from "../../components/Layout";
import { ThemeToggle } from "../../components/ThemeToggle";

export function DocsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-4">
          <Link to="/sign-in" className="text-xs font-medium text-[var(--primary)] hover:underline">
            Sign in
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        <div className="border-b border-[var(--border)] pb-6">
          <h1 className="text-3xl font-semibold text-[var(--text)]">Auth Documentation</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Independent OAuth 2.1, OpenID Connect, Passkey, and MCP authorization server for the
            Aman Sanoj product ecosystem.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-[var(--text)]">Discovery & Endpoints</h2>
          <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]">
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-[var(--border)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">Issuer</th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    https://auth.amansanoj.com
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">
                    OIDC Discovery
                  </th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /.well-known/openid-configuration
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">
                    OAuth AS Metadata
                  </th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /.well-known/oauth-authorization-server
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">JWKS</th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">/api/auth/jwks</td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">
                    Authorization
                  </th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /api/auth/oauth2/authorize
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">Token</th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /api/auth/oauth2/token
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">
                    UserInfo
                  </th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /api/auth/oauth2/userinfo
                  </td>
                </tr>
                <tr>
                  <th className="px-4 py-2.5 font-medium text-[var(--muted-foreground)]">
                    Revocation
                  </th>
                  <td className="px-4 py-2.5 font-mono text-[var(--text)]">
                    /api/auth/oauth2/revoke
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-[var(--text)]">Trust Boundaries</h2>
          <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
            Auth uses host-only session cookies scoped strictly to{" "}
            <code className="text-[var(--text)]">auth.amansanoj.com</code>. Relying applications
            never share Auth cookies and must establish their own server-side sessions via OAuth 2.1
            Authorization Code + PKCE (S256).
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-[var(--text)]">MCP Authorization</h2>
          <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
            Remote MCP servers advertise Auth via RFC 9728 Protected Resource Metadata and validate
            RFC 9068 JWT access tokens against{" "}
            <code className="text-[var(--text)]">https://auth.amansanoj.com/api/auth/jwks</code>,
            verifying <code className="text-[var(--text)]">iss</code>,{" "}
            <code className="text-[var(--text)]">aud</code> (bound to the RFC 8707{" "}
            <code className="text-[var(--text)]">resource</code> parameter),{" "}
            <code className="text-[var(--text)]">exp</code>, and{" "}
            <code className="text-[var(--text)]">scope</code>.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-[var(--text)]">Machine-Readable Docs</h2>
          <div className="flex gap-4 text-sm">
            <a href="/llms.txt" className="font-mono text-[var(--primary)] hover:underline">
              /llms.txt
            </a>
            <a href="/llms-full.txt" className="font-mono text-[var(--primary)] hover:underline">
              /llms-full.txt
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
