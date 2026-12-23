import { FileText, MagnifyingGlass } from "@phosphor-icons/react";
import { type ReactNode, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BrandMark } from "../../components/Layout";
import { ThemeToggle } from "../../components/ThemeToggle";
import { CopyButton } from "../../components/ui";
import docsData from "../../generated/docs-data.json";

interface DocHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

interface DocPageData {
  slug: string;
  title: string;
  description: string;
  body: string;
  headings: DocHeading[];
}

const PAGES = docsData as DocPageData[];

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s-]/g, "")
    .trim()
    .replaceAll(/\s+/g, "-");
}

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    const key = `inline-${idx}-${part.slice(0, 12)}`;
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded border border-[var(--border)] bg-[var(--muted)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--text)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={key} className="font-semibold text-[var(--text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={key}
          href={linkMatch[2]}
          className="font-medium text-[var(--primary)] underline decoration-[var(--secondary)] underline-offset-4 hover:opacity-80"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}

function MarkdownBody({ body }: { body: string }) {
  const lines = body.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      const code = codeLines.join("\n");
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-4 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--muted)]/60 px-3.5 py-1.5">
            <span className="font-mono text-xs text-[var(--muted-foreground)]">
              {lang || "text"}
            </span>
            <CopyButton value={code} label="Copy" />
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--text)]">
            <code>{code}</code>
          </pre>
        </div>,
      );
      i++;
      continue;
    }

    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      blocks.push(
        <h2
          key={`h2-${i}`}
          id={slugifyHeading(text)}
          className="mt-8 mb-3 scroll-mt-20 text-2xl font-semibold text-[var(--text)]"
        >
          {text}
        </h2>,
      );
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      const text = line.slice(4).trim();
      blocks.push(
        <h3
          key={`h3-${i}`}
          id={slugifyHeading(text)}
          className="mt-6 mb-2 scroll-mt-20 text-xl font-semibold text-[var(--text)]"
        >
          {text}
        </h3>,
      );
      i++;
      continue;
    }

    if (line.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      const rows = tableLines
        .filter((r) => !/^\|[\s-|]+\|$/.test(r.trim()))
        .map((r) =>
          r
            .split("|")
            .slice(1, -1)
            .map((cell) => cell.trim()),
        );
      const [header, ...bodyRows] = rows;
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-4 overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]"
        >
          <table className="w-full text-left text-sm">
            {header && (
              <thead className="border-b border-[var(--border)] bg-[var(--muted)]/50">
                <tr>
                  {header.map((h, hi) => (
                    <th
                      key={`th-${hi}-${h}`}
                      className="px-4 py-2.5 text-xs font-semibold text-[var(--text)]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-[var(--border)]">
              {bodyRows.map((row, ri) => (
                <tr key={`tr-${ri}-${row[0] ?? ""}`}>
                  {row.map((cell, ci) => (
                    <td
                      key={`td-${ri}-${ci}-${cell.slice(0, 8)}`}
                      className="px-4 py-2.5 text-xs text-[var(--muted-foreground)]"
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) {
        items.push(lines[i].slice(2).trim());
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-3 list-disc space-y-1.5 pl-5 text-base leading-relaxed text-[var(--muted-foreground)]"
        >
          {items.map((item, idx) => (
            <li key={`li-${idx}-${item.slice(0, 12)}`}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s/, "").trim());
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-3 list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-[var(--muted-foreground)]"
        >
          {items.map((item, idx) => (
            <li key={`li-${idx}-${item.slice(0, 12)}`}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-3 text-base leading-relaxed text-[var(--muted-foreground)]">
        {renderInline(line)}
      </p>,
    );
    i++;
  }

  return <div>{blocks}</div>;
}

export function DocsPage() {
  const { slug } = useParams();
  const [query, setQuery] = useState("");

  const activePage = useMemo(() => {
    return PAGES.find((p) => p.slug === slug) ?? PAGES[0];
  }, [slug]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return PAGES.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius)] focus:bg-[var(--primary)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--primary-foreground)]"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--background)] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <BrandMark />
          <span className="text-xs font-medium text-[var(--muted-foreground)]">Documentation</span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/sign-in" className="text-xs font-medium text-[var(--primary)] hover:underline">
            Sign in
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1436px] flex-1 flex-col gap-8 px-4 py-8 lg:flex-row lg:px-6">
        {/* Sidebar */}
        <aside className="w-full shrink-0 space-y-4 lg:w-64">
          <div className="relative">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--muted-foreground)]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search documentation"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs..."
              className="min-h-10 w-full rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] py-1.5 pr-3 pl-9 text-sm text-[var(--text)] placeholder:text-[var(--muted-foreground)]"
            />
          </div>

          {searchResults ? (
            <div className="space-y-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-2">
              <p className="px-2 py-1 text-xs font-medium text-[var(--muted-foreground)]">
                {searchResults.length} result{searchResults.length === 1 ? "" : "s"}
              </p>
              {searchResults.map((p) => (
                <Link
                  key={p.slug}
                  to={`/docs/${p.slug}`}
                  onClick={() => setQuery("")}
                  className="block rounded-[var(--radius)] px-2.5 py-2 text-sm hover:bg-[var(--muted)]"
                >
                  <span className="font-medium text-[var(--text)]">
                    <mark>{p.title}</mark>
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--muted-foreground)]">
                    {p.description}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <nav aria-label="Documentation sections">
              <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:pb-0">
                {PAGES.map((p) => {
                  const active = p.slug === activePage.slug;
                  return (
                    <li key={p.slug} className="shrink-0">
                      <Link
                        to={`/docs/${p.slug}`}
                        aria-current={active ? "page" : undefined}
                        className={`block rounded-[var(--radius)] px-3 py-2 text-sm transition-colors ${
                          active
                            ? "bg-[var(--muted)] font-medium text-[var(--primary)]"
                            : "text-[var(--muted-foreground)] hover:bg-[var(--muted)]/60 hover:text-[var(--text)]"
                        }`}
                      >
                        {p.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </aside>

        {/* Main Content */}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 max-w-3xl outline-none">
          <div className="border-b border-[var(--border)] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-[2rem] font-bold leading-[1.2] text-[var(--text)]">
                {activePage.title}
              </h1>
              <a
                href={`/docs/${activePage.slug}.md`}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border)] px-2.5 py-1 font-mono text-xs text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--text)]"
              >
                <FileText size={14} aria-hidden="true" />
                <span>Markdown</span>
              </a>
            </div>
            <p className="mt-2 text-base text-[var(--muted-foreground)]">
              {activePage.description}
            </p>
          </div>

          <MarkdownBody body={activePage.body} />
        </main>

        {/* On-page TOC */}
        {activePage.headings.length > 0 && (
          <aside className="hidden w-52 shrink-0 xl:block" aria-label="On this page">
            <div className="sticky top-20 space-y-2">
              <p className="text-xs font-semibold text-[var(--text)]">On this page</p>
              <ul className="space-y-1.5 border-l border-[var(--border)] pl-3 text-xs">
                {activePage.headings.map((h) => (
                  <li key={h.id} className={h.level === 3 ? "pl-2" : ""}>
                    <a
                      href={`#${h.id}`}
                      className="text-[var(--muted-foreground)] hover:text-[var(--text)]"
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] px-4 py-4 text-xs text-[var(--muted-foreground)] sm:px-6">
        <span>Aman Sanoj</span>
        <div className="flex items-center gap-4">
          <a href="/llms.txt" className="font-mono hover:text-[var(--text)]">
            llms.txt
          </a>
          <a href="/llms-full.txt" className="font-mono hover:text-[var(--text)]">
            llms-full.txt
          </a>
          <Link to="/privacy" className="hover:text-[var(--text)]">
            Privacy
          </Link>
        </div>
      </footer>
    </div>
  );
}
