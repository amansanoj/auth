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
  UserCircle,
  Wrench,
} from "@phosphor-icons/react";
import { FrameworkProvider } from "fumadocs-core/framework";
import type { Root } from "fumadocs-core/page-tree";
import { DocsLayout } from "fumadocs-ui/layouts/glass";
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
import { type ReactNode, lazy, useEffect } from "react";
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
