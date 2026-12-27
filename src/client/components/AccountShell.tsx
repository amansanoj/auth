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
import { useNavigate } from "react-router-dom";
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
        className={`sticky flex flex-row justify-end gap-2 [grid-area:left-margin/left-margin/right/right] z-20 px-4 md:top-0 md:pt-2 md:px-2 md:h-(--fd-header-height) md:layout:[--fd-header-height:--spacing(12)] md:bg-linear-to-b md:from-fd-background max-md:bottom-0 max-md:mt-auto max-md:h-16 max-md:pb-4 max-md:bg-linear-to-t max-md:from-fd-background ${className ?? ""}`}
        {...props}
      >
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
        {slots.themeSwitch && (
          <slots.themeSwitch className={`${glassPill} shrink-0 px-1.5 max-md:hidden`} />
        )}
        <button
          type="button"
          onClick={signOut}
          disabled={leaving}
          aria-label="Sign out"
          title="Sign out"
          className={`inline-flex size-12 md:size-10 shrink-0 items-center justify-center transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground disabled:opacity-50 cursor-pointer ${glassPill}`}
        >
          <SignOut size={16} weight="regular" aria-hidden="true" />
          <span className="sr-only">{leaving ? "Signing out…" : "Sign out"}</span>
        </button>
        <Drawer.Trigger
          handle={slots.sidebar.drawerHandle}
          render={(triggerProps, { open }) => (
            <button
              {...triggerProps}
              className={`inline-flex size-12 shrink-0 items-center justify-center transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground md:hidden cursor-pointer ${glassPill}`}
              aria-label={open ? "Close Sidebar" : "Open Sidebar"}
            >
              <SidebarSimple size={18} weight="regular" aria-hidden="true" />
            </button>
          )}
        />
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
            className="flex flex-col gap-2 p-6 pb-20 min-w-0 [grid-area:main] md:pt-16 md:pb-10 layout:[--fd-main-width:1200px]"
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
