import { Drawer } from "@base-ui/react/drawer";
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
  SidebarSimple,
  SignOut,
  SlidersHorizontal,
  User,
  Users,
} from "@phosphor-icons/react";
import { FrameworkProvider } from "fumadocs-core/framework";
import type { Node, Root } from "fumadocs-core/page-tree";
import { DocsLayout, useGlassLayout } from "fumadocs-ui/layouts/glass";
import { RootProvider } from "fumadocs-ui/provider/base";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { FUMADOCS_THEME_CONFIG, fumadocsFramework } from "../lib/fumadocs-framework";
import { BrandIcon } from "./BrandIcon";
import { BrandLockup } from "./BrandLogo";
import { Alert } from "./ui";

const glassPill =
  "rounded-full bg-fd-popover/80 text-fd-popover-foreground border border-fd-border backdrop-blur-sm shadow-sm";

function buildAccountTree(isStaff: boolean): Root {
  const children: Node[] = [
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
    children.push(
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

  return { name: "Auth", children };
}

export function AccountShell({
  isStaff = false,
  children,
}: {
  isStaff?: boolean;
  children: ReactNode;
}) {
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

  const tree = useMemo(() => buildAccountTree(isStaff), [isStaff]);

  const AccountHeader = ({ className, ...props }: ComponentProps<"div">) => {
    const { slots } = useGlassLayout();
    const sidebar = slots.sidebar.use();

    return (
      <div
        className={`sticky top-0 z-20 flex flex-row items-center justify-between gap-2 [grid-area:left-margin/left-margin/right/right] h-14 px-4 border-b border-fd-border bg-fd-background/90 backdrop-blur-md max-md:self-start md:justify-end md:pt-2 md:px-2 md:h-(--fd-header-height) md:layout:[--fd-header-height:--spacing(12)] md:border-b-0 md:bg-transparent md:backdrop-blur-none md:bg-linear-to-b md:from-fd-background ${className ?? ""}`}
        {...props}
      >
        <Link to="/" className="brand-lockup md:hidden">
          <BrandLockup />
        </Link>
        {sidebar.collapsible && sidebar.collapsed && (
          <button
            type="button"
            aria-label="Show Sidebar"
            aria-controls="nd-sidebar"
            aria-expanded={false}
            onClick={() => sidebar.setCollapsed(false)}
            className={`inline-flex size-10 me-auto shrink-0 items-center justify-center transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground max-md:hidden cursor-pointer ${glassPill}`}
          >
            <SidebarSimple size={16} weight="regular" aria-hidden="true" />
          </button>
        )}
        <div className="flex items-center gap-1.5 md:gap-2">
          {slots.themeSwitch && (
            <slots.themeSwitch className={`${glassPill} shrink-0 px-1.5 max-md:hidden`} />
          )}
          <button
            type="button"
            onClick={signOut}
            disabled={leaving}
            aria-label="Sign out"
            title="Sign out"
            className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-fd-border bg-fd-popover/80 text-fd-popover-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground disabled:opacity-50 cursor-pointer md:size-10 ${glassPill}`}
          >
            <SignOut size={16} weight="regular" aria-hidden="true" />
            <span className="sr-only">{leaving ? "Signing out…" : "Sign out"}</span>
          </button>
          <Drawer.Trigger
            handle={slots.sidebar.drawerHandle}
            render={(triggerProps, { open }) => (
              <button
                {...triggerProps}
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-fd-border bg-fd-popover/80 text-fd-popover-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground md:hidden cursor-pointer"
                aria-label={open ? "Close Sidebar" : "Open Sidebar"}
              >
                <SidebarSimple size={18} weight="regular" aria-hidden="true" />
              </button>
            )}
          />
        </div>
      </div>
    );
  };

  return (
    <FrameworkProvider {...fumadocsFramework}>
      <RootProvider theme={FUMADOCS_THEME_CONFIG} search={{ enabled: false }}>
        <DocsLayout
          tree={tree}
          themeSwitch={{ mode: "light-dark-system" }}
          nav={{
            title: <BrandLockup />,
            url: "/",
          }}
          links={[
            {
              type: "icon",
              label: "Documentation",
              text: "Docs",
              icon: <BookOpen size={16} weight="regular" />,
              url: "/docs",
            },
            {
              type: "icon",
              label: "GitHub",
              text: "GitHub",
              icon: <BrandIcon brand="github" size={16} />,
              url: "https://github.com/amansanoj/auth",
              external: true,
            },
          ]}
          slots={{ header: AccountHeader }}
        >
          <main
            id="nd-page"
            data-fd-full="true"
            className="flex flex-col gap-2 px-4 pt-18 pb-10 min-w-0 [grid-area:main] md:p-6 md:pt-16 md:pb-10 layout:[--fd-main-width:1200px]"
          >
            {failed && (
              <div className="account-content pb-0">
                <Alert variant="destructive">
                  Couldn’t sign out. Check your connection and try again.
                </Alert>
              </div>
            )}
            <div className="account-content">{children}</div>
          </main>
        </DocsLayout>
      </RootProvider>
    </FrameworkProvider>
  );
}
