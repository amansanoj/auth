import {
  AppWindow,
  ClockCounterClockwise,
  Devices,
  GearSix,
  House,
  ShieldCheck,
  SignOut,
  User,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { ThemeToggle } from "./ThemeToggle";

export function BrandMark() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[var(--text)]"
    >
      <svg width="20" height="20" viewBox="0 0 90 90" aria-hidden="true" className="shrink-0">
        <rect x="0" y="0" width="90" height="30" fill="#263450" />
        <rect x="0" y="30" width="45" height="30" fill="#1a1a1a" />
        <rect x="45" y="30" width="45" height="30" fill="#fafafa" />
        <rect x="0" y="60" width="54" height="30" fill="#afbdd9" />
        <rect x="54" y="60" width="36" height="30" fill="#f0a133" />
      </svg>
      <span style={{ fontFamily: "var(--font-display)" }}>Auth</span>
    </Link>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius)] focus:bg-[var(--primary)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--primary-foreground)]"
      >
        Skip to content
      </a>
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-3">
          <Link
            to="/docs"
            className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--text)]"
          >
            Docs
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-10 outline-none"
      >
        <div className="w-full max-w-[400px]">
          <div className="mb-6">
            <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--brand-gold-ink)]">
              Aman Sanoj Identity
            </p>
            <h1 className="text-2xl font-semibold text-[var(--text)]">{title}</h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">{subtitle}</p>
            )}
          </div>
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-6">
            {children}
          </div>
        </div>
      </main>
      <footer className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted-foreground)] sm:px-6">
        <span>Aman Sanoj</span>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:text-[var(--text)]">
            Privacy
          </Link>
          <Link to="/docs" className="hover:text-[var(--text)]">
            Documentation
          </Link>
        </div>
      </footer>
    </div>
  );
}

export function DashboardShell({
  user,
  children,
}: {
  user: { name: string; email: string; role?: string };
  children: ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { to: "/", label: "Overview", icon: House },
    { to: "/profile", label: "Profile", icon: User },
    { to: "/security", label: "Security", icon: ShieldCheck },
    { to: "/sessions", label: "Sessions", icon: Devices },
    { to: "/applications", label: "Applications", icon: AppWindow },
    { to: "/activity", label: "Activity", icon: ClockCounterClockwise },
    ...(user.role === "admin" ? [{ to: "/admin", label: "Admin", icon: GearSix }] : []),
  ];

  const handleSignOut = async () => {
    await authClient.signOut();
    navigate("/sign-in");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius)] focus:bg-[var(--primary)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--primary-foreground)]"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--background)] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <BrandMark />
          <span className="hidden text-xs text-[var(--muted-foreground)] sm:inline">
            {user.email}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/docs"
            className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--text)]"
          >
            Docs
          </Link>
          <ThemeToggle />
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text)] hover:bg-[var(--muted)]"
          >
            <SignOut size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row md:px-6 md:py-8">
        <nav aria-label="Account sections" className="w-full shrink-0 md:w-48">
          <p className="mb-2 hidden px-3 font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--brand-gold-ink)] md:block">
            Account
          </p>
          <ul className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <li key={item.to} className="shrink-0">
                  <Link
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-2.5 rounded-[var(--radius)] px-3 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[var(--muted)] text-[var(--primary)]"
                        : "text-[var(--muted-foreground)] hover:bg-[var(--muted)]/60 hover:text-[var(--text)]"
                    }`}
                  >
                    <Icon size={17} weight={active ? "fill" : "regular"} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
