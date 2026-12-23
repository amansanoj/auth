import { Link } from "react-router-dom";
import { BrandMark } from "../../components/Layout";
import { ThemeToggle } from "../../components/ThemeToggle";

export function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-4">
          <Link
            to="/docs"
            className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--text)]"
          >
            Docs
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10 sm:px-6">
        <div className="border-b border-[var(--border)] pb-6">
          <h1 className="text-3xl font-semibold text-[var(--text)]">Privacy Policy</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            How Auth stores and processes identity data.
          </p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
          <h2 className="text-lg font-semibold text-[var(--text)]">Data Stored</h2>
          <p>
            Auth stores only the data required to authenticate you and issue authorized tokens: your
            name, email address, hashed password (if configured), passkey public keys, encrypted
            TOTP secrets, active session metadata, OAuth consent records, and security activity
            logs.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
          <h2 className="text-lg font-semibold text-[var(--text)]">No Third-Party Tracking</h2>
          <p>
            Auth does not use third-party analytics, advertising trackers, or external social
            identity providers. Authentication cookies are strictly host-only on{" "}
            <code className="text-[var(--text)]">auth.amansanoj.com</code>.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
          <h2 className="text-lg font-semibold text-[var(--text)]">Export & Deletion</h2>
          <p>
            You may export your identity data or permanently delete your Auth account at any time
            from the{" "}
            <Link to="/profile" className="font-medium text-[var(--primary)] hover:underline">
              Profile
            </Link>{" "}
            settings page.
          </p>
        </section>
      </main>
    </div>
  );
}
