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
import { useEffect } from "react";
import Markdown from "react-markdown";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { FumadocsShell } from "../../components/FumadocsShell";
import pages from "../../generated/docs-data.json";
import { authClient } from "../../lib/auth-client";
import { usePublicMetadata } from "./usePublicMetadata";

export function DocsPage() {
  const { slug = "overview" } = useParams();
  const { hash, pathname } = useLocation();
  const { data: session } = authClient.useSession();
  const user = session?.user as { role?: string } | undefined;
  const isStaff = user?.role === "admin" || user?.role === "manager";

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
    <FumadocsShell authenticated={Boolean(user)} isStaff={isStaff}>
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
          <link rel="alternate" type="text/plain" href="/llms.txt" title="Documentation index" />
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
    </FumadocsShell>
  );
}
