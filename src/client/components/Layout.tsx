import {
  AppWindow,
  BookOpen,
  ClipboardText,
  ClockCounterClockwise,
  Database,
  Devices,
  EnvelopeSimple,
  GearSix,
  House,
  Key,
  List,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  User,
  Users,
} from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { ThemeToggle } from "./ThemeToggle";
import { Alert, Button, Modal } from "./ui";

export function BrandMark() {
  return (
    <Link to="/" className="brand-lockup">
      <span className="brand-symbol" aria-hidden="true" />
      Auth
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

const groups = [
  {
    label: "Account",
    items: [
      { to: "/", label: "Overview", icon: House },
      { to: "/profile", label: "Profile", icon: User },
    ],
  },
  {
    label: "Access",
    items: [
      { to: "/security", label: "Security", icon: ShieldCheck },
      { to: "/sessions", label: "Sessions", icon: Devices },
      { to: "/applications", label: "Applications", icon: AppWindow },
      { to: "/activity", label: "Activity", icon: ClockCounterClockwise },
    ],
  },
  {
    label: "Administration",
    items: [
      { to: "/admin", label: "Overview", icon: GearSix },
      { to: "/admin/users", label: "Users", icon: Users },
      { to: "/admin/clients", label: "Clients", icon: Key },
      { to: "/admin/resources", label: "Resources", icon: Database },
      { to: "/admin/invitations", label: "Invitations", icon: EnvelopeSimple },
      { to: "/admin/audit", label: "Audit log", icon: ClipboardText },
      { to: "/admin/settings", label: "Settings", icon: SlidersHorizontal },
    ],
  },
];

export function DashboardShell({
  user,
  children,
}: { user: { name: string; email: string; role?: string }; children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setLeaving(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      navigate("/sign-in", { replace: true, state: { signedOut: true } });
    } catch {
      setFailed(true);
      setLeaving(false);
    }
  }
  const isAdmin = user.role === "admin" || user.role === "superadmin";
  const visibleGroups = isAdmin ? groups : groups.slice(0, 2);
  const isNavActive = (to: string) =>
    to === "/admin/users"
      ? pathname === "/admin/users" || pathname.startsWith("/admin/users/")
      : pathname === to;
  const activeItem = visibleGroups
    .flatMap((group) => group.items)
    .find((item) => isNavActive(item.to));
  const navigation = (
    <div className="account-links">
      {visibleGroups.map((group) => (
        <div key={group.label} className="account-link-group">
          <p className="nav-group-label">{group.label}</p>
          {group.items.map(({ icon: Icon, label, to }) => (
            <Link
              to={to}
              key={to}
              onClick={() => setOpen(false)}
              aria-current={isNavActive(to) ? "page" : undefined}
            >
              <Icon size={18} weight={isNavActive(to) ? "fill" : "regular"} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <Frame
      actions={
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={signOut}
          disabled={leaving}
          aria-label="Sign out"
        >
          <SignOut aria-hidden="true" size={18} />
          <span className="hidden sm:inline">{leaving ? "Signing out…" : "Sign out"}</span>
        </Button>
      }
    >
      <div className="frame account-grid">
        <nav aria-label="Account sections">
          <div className="hidden md:block">{navigation}</div>
          <div className="flex items-center justify-between md:hidden">
            <button
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius)] px-2 text-sm font-medium text-[var(--text)] transition-colors duration-150 hover:bg-[var(--muted)]"
              type="button"
              aria-label="Account menu"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <List size={20} aria-hidden="true" />
              <span>{activeItem?.label ?? "Account menu"}</span>
            </button>
          </div>
          <Modal open={open} title="Account" onClose={() => setOpen(false)}>
            {navigation}
          </Modal>
        </nav>
        <main id="main-content" tabIndex={-1} className="account-content">
          {failed && (
            <Alert variant="destructive">
              Couldn’t sign out. Check your connection and try again.
            </Alert>
          )}
          {children}
        </main>
      </div>
    </Frame>
  );
}
