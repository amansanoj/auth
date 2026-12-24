import { type Framework, FrameworkProvider } from "fumadocs-core/framework";
import type { Root } from "fumadocs-core/page-tree";
import { DocsLayout } from "fumadocs-ui/layouts/spacious";
import {
  DocsPage as Article,
  DocsBody,
  DocsDescription,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/spacious/page";
import mdx from "fumadocs-ui/mdx";
import { RootProvider } from "fumadocs-ui/provider/base";
import { lazy, useEffect, useMemo, useSyncExternalStore } from "react";
import Markdown from "react-markdown";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { ThemeToggle } from "../../components/ThemeToggle";
import pages from "../../generated/docs-data.json";
import { usePublicMetadata } from "./usePublicMetadata";
import "./docs.css";

const DocsSearch = lazy(() => import("./DocsSearch"));

// BrowserRouter does not supply the data-router revalidator required by
// Fumadocs' Framework Mode provider. Keep navigation in the existing SPA.
const framework: Framework = {
  usePathname: () => useLocation().pathname,
  useParams: () => ({ slug: useParams().slug ?? "overview" }),
  useRouter() {
    const navigate = useNavigate();
    return useMemo(() => ({ push: navigate, refresh: () => navigate(0) }), [navigate]);
  },
  Link: ({ href, prefetch: _, ...props }) => <Link to={href ?? "/docs"} {...props} />,
};

const tree: Root = {
  name: "Auth",
  children: pages.flatMap(({ title, url, section }) => [
    ...(section ? [{ type: "separator" as const, name: section }] : []),
    { type: "page" as const, name: title, url },
  ]),
};

const mobile = window.matchMedia("(width < 48rem)");
function subscribe(listener: () => void) {
  mobile.addEventListener("change", listener);
  return () => mobile.removeEventListener("change", listener);
}

function DocsActions() {
  return (
    <div className="ms-auto flex items-center">
      <ThemeToggle />
    </div>
  );
}

export function DocsPage() {
  const compact = useSyncExternalStore(subscribe, () => mobile.matches);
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
    <FrameworkProvider {...framework}>
      <RootProvider theme={{ enabled: false }} search={{ SearchDialog: DocsSearch }}>
        <DocsLayout
          tree={tree}
          themeSwitch={{ enabled: false }}
          nav={{
            title: ({ className }) => (
              <>
                <Link to="/" className={className}>
                  <span className="brand-symbol" aria-hidden="true" />
                  <span
                    className="text-[15px] font-semibold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Auth
                  </span>
                </Link>
                {compact && <ThemeToggle />}
              </>
            ),
          }}
          slots={{ actions: compact ? () => null : DocsActions }}
          links={[{ text: "Sign in", url: "/sign-in" }]}
        >
          {page ? (
            <Article
              key={slug}
              toc={page.headings.map(({ id, text, level }) => ({
                url: `#${id}`,
                title: text,
                depth: level,
              }))}
              tableOfContent={{ style: "clerk" }}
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
            <Article full footer={{ enabled: false }}>
              <DocsTitle>Page not found</DocsTitle>
              <Link to="/docs">Back to overview</Link>
            </Article>
          )}
        </DocsLayout>
      </RootProvider>
    </FrameworkProvider>
  );
}
