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
import { type ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { ThemeToggle } from "./ThemeToggle";

export function BrandMark() {
  return (
    <Link
      to="/"
      className="inline-flex shrink-0 items-center gap-2.5 text-base font-semibold tracking-tight text-[var(--text)]"
    >
      <span className="brand-symbol" aria-hidden="true" />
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
    <div className="flex min-h-dvh flex-col bg-[var(--background)]">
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
        className="flex flex-1 items-center justify-center px-6 py-8 outline-none"
      >
        <div className="w-full auth-form max-w-sm">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-[var(--text)]">{title}</h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">{subtitle}</p>
            )}
          </div>
          <div className="text-sm">{children}</div>
        </div>
      </main>
      <footer className="flex items-center justify-between px-4 py-4 text-xs text-[var(--muted-foreground)] sm:px-6">
        <a href="https://amansanoj.com">Aman Sanoj</a>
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

  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const handleSignOut = async () => {
    setLeaving(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      navigate("/sign-in", { replace: true });
    } catch {
      setLeaving(false);
      setFailed(true);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--background)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius)] focus:bg-[var(--primary)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--primary-foreground)]"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--background)] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 overflow-hidden pr-2">
          <BrandMark />
          <span className="hidden min-w-0 truncate text-sm text-[var(--muted-foreground)] sm:inline">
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
            aria-label="Sign out"
            disabled={leaving}
            onClick={handleSignOut}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border)] px-3 text-xs font-medium text-[var(--text)] hover:bg-[var(--muted)]"
          >
            <SignOut size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {failed && (
        <p role="alert" className="text-center text-sm text-[var(--destructive)]">
          Could not sign out. Check your connection and try again.
        </p>
      )}
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row md:px-6 md:py-10 md:gap-12">
        <nav aria-label="Account sections" className="w-full shrink-0 md:w-48">
          <label className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-3 text-sm font-medium md:hidden">
            Account
            <select
              value={location.pathname}
              onChange={(event) => navigate(event.target.value)}
              className="min-h-11 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] px-3"
            >
              {navItems.map((item) => (
                <option key={item.to} value={item.to}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <ul className="hidden gap-1 md:flex md:flex-col md:sticky md:top-20">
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
                        ? "bg-[var(--primary)]/10 text-[var(--primary)]"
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

        <main
          id="main-content"
          tabIndex={-1}
          className="account-content min-w-0 flex-1 outline-none"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
