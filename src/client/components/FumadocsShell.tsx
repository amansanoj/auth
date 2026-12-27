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
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  User,
  Users,
} from "@phosphor-icons/react";
import { type Framework, FrameworkProvider } from "fumadocs-core/framework";
import type { Node, Root } from "fumadocs-core/page-tree";
import { DocsLayout } from "fumadocs-ui/layouts/spacious";
import { DocsPage } from "fumadocs-ui/layouts/spacious/page";
import { RootProvider } from "fumadocs-ui/provider/base";
import { type ReactNode, lazy, useMemo, useState, useSyncExternalStore } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import pages from "../generated/docs-data.json";
import { authClient } from "../lib/auth-client";
import { BrandLockup } from "./BrandLogo";
import { ThemeToggle } from "./ThemeToggle";
import { Alert, Button } from "./ui";

const DocsSearch = lazy(() => import("../pages/public/DocsSearch"));

const framework: Framework = {
  usePathname: () => useLocation().pathname,
  useParams: () => ({ slug: useParams().slug ?? "overview" }),
  useRouter() {
    const navigate = useNavigate();
    return useMemo(() => ({ push: navigate, refresh: () => navigate(0) }), [navigate]);
  },
  Link: ({ href, prefetch: _, ...props }) => <Link to={href ?? "/docs"} {...props} />,
};

const docsChildren: Node[] = pages.flatMap(({ title, url, section }) => [
  ...(section ? [{ type: "separator" as const, name: section }] : []),
  { type: "page" as const, name: title, url },
]);

function buildAppChildren(isStaff: boolean): Node[] {
  const nodes: Node[] = [
    { type: "separator", name: "Account" },
    { type: "page", name: "Overview", url: "/", icon: <House size={16} weight="regular" /> },
    { type: "page", name: "Profile", url: "/profile", icon: <User size={16} weight="regular" /> },
    { type: "separator", name: "Access" },
    {
      type: "page",
      name: "Security",
      url: "/security",
      icon: <ShieldCheck size={16} weight="regular" />,
    },
    {
      type: "page",
      name: "Sessions",
      url: "/sessions",
      icon: <Devices size={16} weight="regular" />,
    },
    {
      type: "page",
      name: "Applications",
      url: "/applications",
      icon: <AppWindow size={16} weight="regular" />,
    },
    {
      type: "page",
      name: "Activity",
      url: "/activity",
      icon: <ClockCounterClockwise size={16} weight="regular" />,
    },
  ];

  if (isStaff) {
    nodes.push(
      { type: "separator", name: "Administration" },
      {
        type: "page",
        name: "Overview",
        url: "/admin",
        icon: <GearSix size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Users",
        url: "/admin/users",
        icon: <Users size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Clients",
        url: "/admin/clients",
        icon: <Key size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Resources",
        url: "/admin/resources",
        icon: <Database size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Invitations",
        url: "/admin/invitations",
        icon: <EnvelopeSimple size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Audit log",
        url: "/admin/audit",
        icon: <ClipboardText size={16} weight="regular" />,
      },
      {
        type: "page",
        name: "Settings",
        url: "/admin/settings",
        icon: <SlidersHorizontal size={16} weight="regular" />,
      },
    );
  }

  return nodes;
}

const mobileQuery = window.matchMedia("(width < 48rem)");
function subscribeMobile(listener: () => void) {
  mobileQuery.addEventListener("change", listener);
  return () => mobileQuery.removeEventListener("change", listener);
}

export function FumadocsShell({
  authenticated,
  isStaff = false,
  children,
}: {
  authenticated: boolean;
  isStaff?: boolean;
  children: ReactNode;
}) {
  const compact = useSyncExternalStore(subscribeMobile, () => mobileQuery.matches);
  const navigate = useNavigate();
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

  const tree: Root = useMemo(() => {
    if (!authenticated) {
      return {
        name: "Auth",
        children: docsChildren,
      };
    }
    return {
      name: "Auth",
      children: [
        {
          type: "folder",
          name: "Account",
          description: "Identity, security, and administration",
          icon: <User size={16} weight="regular" />,
          root: true,
          defaultOpen: true,
          children: buildAppChildren(isStaff),
        },
        {
          type: "folder",
          name: "Documentation",
          description: "Guides, OAuth, and MCP specs",
          icon: <BookOpen size={16} weight="regular" />,
          root: true,
          children: docsChildren,
        },
      ],
    };
  }, [authenticated, isStaff]);

  const signOutButton = authenticated ? (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={signOut}
      disabled={leaving}
      aria-label="Sign out"
    >
      <SignOut aria-hidden="true" size={16} />
      <span className="hidden sm:inline">{leaving ? "Signing out…" : "Sign out"}</span>
    </Button>
  ) : null;

  const DesktopActions = () => (
    <div className="ms-auto flex items-center gap-2">
      <ThemeToggle />
      {signOutButton}
    </div>
  );

  return (
    <FrameworkProvider {...framework}>
      <RootProvider theme={{ enabled: false }} search={{ SearchDialog: DocsSearch }}>
        <DocsLayout
          tree={tree}
          themeSwitch={{ enabled: false }}
          nav={{
            title: ({ className }) => (
              <>
                <Link to={authenticated ? "/" : "/docs"} className={className}>
                  <BrandLockup />
                </Link>
                {compact && (
                  <div className="ms-auto flex items-center gap-1.5">
                    <ThemeToggle />
                    {signOutButton}
                  </div>
                )}
              </>
            ),
          }}
          slots={{ actions: compact ? () => null : DesktopActions }}
        >
          {failed && (
            <div className="px-4 pt-4 md:px-8">
              <Alert variant="destructive">
                Couldn’t sign out. Check your connection and try again.
              </Alert>
            </div>
          )}
          {children}
        </DocsLayout>
      </RootProvider>
    </FrameworkProvider>
  );
}

export function AppDocsPage({ children }: { children: ReactNode }) {
  return (
    <DocsPage
      full
      breadcrumb={{ enabled: false }}
      footer={{ enabled: false }}
      tableOfContent={{ enabled: false }}
      tableOfContentPopover={{ enabled: false }}
    >
      <div className="account-content">{children}</div>
    </DocsPage>
  );
}
