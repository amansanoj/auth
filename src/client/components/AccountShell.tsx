import {
  AppWindow,
  BookOpen,
  ClipboardText,
  ClockCounterClockwise,
  Database,
  Devices,
  EnvelopeSimple,
  GearSix,
  GithubLogo,
  House,
  Key,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  User,
  Users,
} from "@phosphor-icons/react";
import { FrameworkProvider } from "fumadocs-core/framework";
import type { Node, Root } from "fumadocs-core/page-tree";
import { DocsLayout } from "fumadocs-ui/layouts/spacious";
import { DocsPage } from "fumadocs-ui/layouts/spacious/page";
import { HeaderActions } from "fumadocs-ui/layouts/spacious/slots/actions";
import { RootProvider } from "fumadocs-ui/provider/base";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { FUMADOCS_THEME_CONFIG, fumadocsFramework } from "../lib/fumadocs-framework";
import { BrandLockup } from "./BrandLogo";
import { Alert } from "./ui";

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

  const AccountHeaderActions = ({ className, ...props }: ComponentProps<"div">) => (
    <div className={`flex items-center gap-0.5 ${className ?? ""}`} {...props}>
      <HeaderActions />
      <button
        type="button"
        onClick={signOut}
        disabled={leaving}
        aria-label="Sign out"
        title="Sign out"
        className="inline-flex size-7.5 items-center justify-center rounded-md text-fd-muted-foreground transition-colors duration-150 hover:bg-fd-accent hover:text-fd-accent-foreground disabled:opacity-50 cursor-pointer"
      >
        <SignOut size={16} weight="regular" aria-hidden="true" />
        <span className="sr-only">{leaving ? "Signing out…" : "Sign out"}</span>
      </button>
    </div>
  );

  return (
    <FrameworkProvider {...fumadocsFramework}>
      <RootProvider theme={FUMADOCS_THEME_CONFIG} search={{ enabled: false }}>
        <DocsLayout
          tree={tree}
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
              icon: <GithubLogo size={16} weight="regular" />,
              url: "https://github.com/amansanoj/auth",
              external: true,
            },
          ]}
          slots={{ actions: AccountHeaderActions }}
        >
          {failed && (
            <div className="px-4 pt-4 md:px-8">
              <Alert variant="destructive">
                Couldn’t sign out. Check your connection and try again.
              </Alert>
            </div>
          )}
          <DocsPage
            full
            breadcrumb={{ enabled: false }}
            footer={{ enabled: false }}
            tableOfContent={{ enabled: false }}
            tableOfContentPopover={{ enabled: false }}
          >
            <div className="account-content">{children}</div>
          </DocsPage>
        </DocsLayout>
      </RootProvider>
    </FrameworkProvider>
  );
}
