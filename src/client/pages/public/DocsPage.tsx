import { Drawer } from "@base-ui/react/drawer";
import {
  BookOpen,
  BracketsCurly,
  ClockCounterClockwise,
  CloudArrowUp,
  Cpu,
  Database,
  FileText,
  Fingerprint,
  Key,
  Lock,
  PlugsConnected,
  RocketLaunch,
  ShieldCheck,
  SidebarSimple,
  UserCircle,
  Wrench,
} from "@phosphor-icons/react";
import { FrameworkProvider } from "fumadocs-core/framework";
import type { Root } from "fumadocs-core/page-tree";
import { DocsLayout, useGlassLayout } from "fumadocs-ui/layouts/glass";
import {
  DocsPage as Article,
  DocsBody,
  DocsDescription,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/glass/page";
import mdx from "fumadocs-ui/mdx";
import { RootProvider } from "fumadocs-ui/provider/base";
import { type ComponentProps, type ReactNode, lazy, useEffect } from "react";
import Markdown from "react-markdown";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { BrandIcon } from "../../components/BrandIcon";
import { BrandLockup } from "../../components/BrandLogo";
import pages from "../../generated/docs-data.json";
import { FUMADOCS_THEME_CONFIG, fumadocsFramework } from "../../lib/fumadocs-framework";
import { usePublicMetadata } from "./usePublicMetadata";

const DocsSearch = lazy(() => import("./DocsSearch"));

const docIcons: Record<string, ReactNode> = {
  overview: <BookOpen size={16} weight="regular" />,
  "getting-started": <RocketLaunch size={16} weight="regular" />,
  "authentication-methods": <Fingerprint size={16} weight="regular" />,
  "sessions-and-tokens": <ClockCounterClockwise size={16} weight="regular" />,
  "application-integration": <PlugsConnected size={16} weight="regular" />,
  "oauth-oidc": <Key size={16} weight="regular" />,
  "mcp-authorization": <Cpu size={16} weight="regular" />,
  "security-architecture": <ShieldCheck size={16} weight="regular" />,
  "api-reference": <BracketsCurly size={16} weight="regular" />,
  deployment: <CloudArrowUp size={16} weight="regular" />,
  "backup-and-recovery": <Database size={16} weight="regular" />,
  privacy: <Lock size={16} weight="regular" />,
  troubleshooting: <Wrench size={16} weight="regular" />,
};

const tree: Root = {
  name: "Auth",
  children: pages.flatMap(({ title, url, section, slug }) => [
    ...(section ? [{ type: "separator" as const, name: section }] : []),
    { type: "page" as const, name: title, url, icon: docIcons[slug] },
  ]),
};

const glassPill =
  "rounded-full bg-fd-popover/80 text-fd-popover-foreground border border-fd-border backdrop-blur-sm shadow-sm";

function DocsHeader({ className, ...props }: ComponentProps<"div">) {
  const { slots } = useGlassLayout();
  const sidebar = slots.sidebar.use();

  return (
    <div
      className={`sticky top-0 z-20 flex flex-row items-center justify-between gap-2 [grid-area:left-margin/left-margin/right/right] h-14 px-4 border-b border-fd-border bg-fd-background/90 backdrop-blur-md max-md:self-start md:justify-end md:pt-2 md:px-2 md:h-(--fd-header-height) md:layout:[--fd-header-height:--spacing(12)] md:border-b-0 md:bg-transparent md:backdrop-blur-none md:bg-linear-to-b md:from-fd-background ${className ?? ""}`}
      {...props}
    >
      <Link to="/docs" className="brand-lockup md:hidden">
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
      {slots.searchTrigger && (
        <div className="@container flex justify-end flex-1 max-md:hidden">
          <slots.searchTrigger.full
            className={`${glassPill} text-fd-muted-foreground ps-3 w-full @sm:max-w-[200px]`}
          />
        </div>
      )}
      <div className="flex items-center gap-1.5 md:gap-2">
        {slots.searchTrigger && (
          <slots.searchTrigger.sm
            variant="secondary"
            size="icon"
            className="size-9 shrink-0 rounded-lg border border-fd-border bg-fd-popover/80 text-fd-popover-foreground md:hidden"
          />
        )}
        {slots.themeSwitch && (
          <slots.themeSwitch className={`${glassPill} shrink-0 px-1.5 max-md:hidden`} />
        )}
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
}

export function DocsPage() {
  const { slug = "overview" } = useParams();
  const { hash, pathname } = useLocation();
  const page = pages.find((item) => item.slug === slug);
  const title = page ? `${page.title} | Auth documentation` : "Page not found | Auth";

  usePublicMetadata(
    title,
    page?.description ?? "This documentation page could not be found.",
    page ? "index, follow" : "noindex, follow",
  );

  useEffect(() => {
    document.title = title;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [title, hash]);

  if (page && pathname !== page.url) return <Navigate replace to={page.url + hash} />;
  const markdownUrl = `/docs/${slug}.md`;
  const githubUrl = `https://github.com/amansanoj/auth/blob/main/content/docs/${page?.filename}`;

  return (
    <FrameworkProvider {...fumadocsFramework}>
      <RootProvider theme={FUMADOCS_THEME_CONFIG} search={{ SearchDialog: DocsSearch }}>
        <DocsLayout
          tree={tree}
          themeSwitch={{ mode: "light-dark-system" }}
          nav={{
            title: <BrandLockup />,
            url: "/docs",
          }}
          links={[
            {
              type: "icon",
              label: "Account",
              text: "Account",
              icon: <UserCircle size={16} weight="regular" />,
              url: "/",
            },
            {
              type: "icon",
              label: "llms.txt",
              text: "llms.txt",
              icon: <FileText size={16} weight="regular" />,
              url: "/llms.txt",
              external: true,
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
          slots={{ header: DocsHeader }}
        >
          {page ? (
            <Article
              key={slug}
              toc={page.headings.map(({ id, text, level }) => ({
                url: `#${id}`,
                title: text,
                depth: level,
              }))}
            >
              <link rel="canonical" href={`https://auth.amansanoj.com${page.url}`} />
              <link rel="alternate" type="text/markdown" href={markdownUrl} />
              <link
                rel="alternate"
                type="text/plain"
                href="/llms.txt"
                title="Documentation index"
              />
              <div className="flex flex-col gap-3 border-b border-fd-border pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <DocsTitle>{page.title}</DocsTitle>
                  <DocsDescription className="mb-0">{page.description}</DocsDescription>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:pt-1">
                  <MarkdownCopyButton markdownUrl={markdownUrl} />
                  <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} />
                </div>
              </div>
              <DocsBody>
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[rehypeSlug]}
                  components={{
                    h2: ({ node, ...props }) => <mdx.h2 {...props} />,
                    h3: ({ node, ...props }) => <mdx.h3 {...props} />,
                    pre: ({ node, ...props }) => <mdx.pre {...props} />,
                    table: ({ node, ...props }) => <mdx.table {...props} />,
                    a: ({ node, ...props }) => <mdx.a {...props} />,
                    blockquote: ({ children }) => <mdx.Callout>{children}</mdx.Callout>,
                  }}
                >
                  {page.body}
                </Markdown>
              </DocsBody>
              <footer className="mt-10 border-t border-fd-border pt-5 text-xs text-fd-muted-foreground">
                <EditOnGitHub href={githubUrl} />
              </footer>
            </Article>
          ) : (
            <Article full>
              <DocsTitle>Page not found</DocsTitle>
              <Link to="/docs">Back to overview</Link>
            </Article>
          )}
        </DocsLayout>
      </RootProvider>
    </FrameworkProvider>
  );
}
