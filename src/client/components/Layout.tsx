import { BookOpen } from "@phosphor-icons/react";
import { RootProvider } from "fumadocs-ui/provider/base";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { FUMADOCS_THEME_CONFIG } from "../lib/fumadocs-framework";
import { AccountShell } from "./AccountShell";
import { BrandIcon } from "./BrandIcon";
import { BrandLockup } from "./BrandLogo";
import { OptionsThemeMenu } from "./OptionsThemeMenu";

export function BrandMark() {
  return (
    <Link to="/" className="brand-lockup">
      <BrandLockup />
    </Link>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={FUMADOCS_THEME_CONFIG} search={{ enabled: false }}>
      <div className="site">
        <header className="site-head">
          <a href="#main-content" className="skip">
            Skip to content
          </a>
          <div className="frame">
            <BrandMark />
            <div className="flex items-center gap-0.5 rounded-lg bg-fd-background">
              <Link
                to="/docs"
                aria-label="Documentation"
                title="Documentation"
                className="inline-flex size-7.5 items-center justify-center rounded-md text-fd-muted-foreground transition-colors duration-150 hover:bg-fd-accent hover:text-fd-accent-foreground"
              >
                <BookOpen size={16} weight="regular" aria-hidden="true" />
              </Link>
              <a
                href="https://github.com/amansanoj/auth"
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                title="GitHub"
                className="inline-flex size-7.5 items-center justify-center rounded-md text-fd-muted-foreground transition-colors duration-150 hover:bg-fd-accent hover:text-fd-accent-foreground"
              >
                <BrandIcon brand="github" size={16} />
              </a>
              <OptionsThemeMenu />
            </div>
          </div>
        </header>
        {children}
        <footer className="frame site-foot">
          <a href="https://amansanoj.com">Aman Sanoj</a>
          <Link to="/privacy">Privacy</Link>
        </footer>
      </div>
    </RootProvider>
  );
}

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <Frame>
      <main id="main-content" tabIndex={-1} className="public-body">
        {children}
      </main>
    </Frame>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: { title: string; subtitle?: string; children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <PublicShell>
      <div className={pathname === "/consent" ? "auth-form consent-form" : "auth-form"}>
        <header className="mb-6">
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="description">{subtitle}</p>}
        </header>
        {children}
      </div>
    </PublicShell>
  );
}

export function DashboardShell({
  user,
  children,
}: { user: { name: string; email: string; role?: string }; children: ReactNode }) {
  const isStaff = user.role === "admin" || user.role === "manager";
  return <AccountShell isStaff={isStaff}>{children}</AccountShell>;
}
