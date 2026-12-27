import { BookOpen } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { BrandLockup } from "./BrandLogo";
import { AppDocsPage, FumadocsShell } from "./FumadocsShell";
import { ThemeToggle } from "./ThemeToggle";

export function BrandMark() {
  return (
    <Link to="/" className="brand-lockup">
      <BrandLockup />
    </Link>
  );
}

function Frame({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="site">
      <header className="site-head">
        <a href="#main-content" className="skip">
          Skip to content
        </a>
        <div className="frame">
          <BrandMark />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/docs" className="docs-link" aria-label="Docs">
              <BookOpen size={18} aria-hidden="true" />
              <span className="hidden sm:inline">Docs</span>
            </Link>
            <ThemeToggle />
            {actions}
          </div>
        </div>
      </header>
      {children}
      <footer className="frame site-foot">
        <a href="https://amansanoj.com">Aman Sanoj</a>
        <Link to="/privacy">Privacy</Link>
      </footer>
    </div>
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
  return (
    <FumadocsShell authenticated isStaff={isStaff}>
      <AppDocsPage>{children}</AppDocsPage>
    </FumadocsShell>
  );
}
