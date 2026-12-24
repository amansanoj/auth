import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { structure } from "fumadocs-core/mdx-plugins/remark-structure";
import { createSearchAPI } from "fumadocs-core/search/server";
import remarkGfm from "remark-gfm";

interface DocHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

const sections: Record<string, string> = {
  overview: "Introduction",
  "authentication-methods": "Account security",
  "application-integration": "Integrations",
  "security-architecture": "Operations",
};

interface DocPage {
  filename: string;
  url: string;
  section?: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  headings: DocHeading[];
}

const CONTENT_DIR = join(process.cwd(), "content/docs");
const GENERATED_DIR = join(process.cwd(), "src/client/generated");
const PUBLIC_DIR = join(process.cwd(), "public");
const PUBLIC_DOCS_DIR = join(PUBLIC_DIR, "docs");

mkdirSync(GENERATED_DIR, { recursive: true });
mkdirSync(PUBLIC_DOCS_DIR, { recursive: true });

function parseMarkdownFile(filename: string, raw: string): DocPage {
  const slug = filename.replace(/^\d+-/, "").replace(/\.md$/, "");
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  let title = slug;
  let description = "";
  let body = raw.trim();

  if (fmMatch) {
    const fm = fmMatch[1];
    body = fmMatch[2].trim();
    const titleMatch = fm.match(/^title:\s*(.+)$/m);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    if (titleMatch) title = titleMatch[1].trim();
    if (descMatch) description = descMatch[1].trim();
  }

  const headings = structure(body, [remarkGfm]).headings.map(({ content, id }) => ({
    level: body.includes(`### ${content}`) ? (3 as const) : (2 as const),
    text: content,
    id,
  }));
  const url = slug === "overview" ? "/docs" : `/docs/${slug}`;
  return { filename, url, section: sections[slug], slug, title, description, body, headings };
}

const files = readdirSync(CONTENT_DIR)
  .filter((f) => f.endsWith(".md"))
  .sort();

const pages: DocPage[] = files.map((file) =>
  parseMarkdownFile(file, readFileSync(join(CONTENT_DIR, file), "utf8")),
);

const WORKER_DIR = join(process.cwd(), "src/generated");
mkdirSync(WORKER_DIR, { recursive: true });
writeFileSync(
  join(WORKER_DIR, "docs-slugs.json"),
  `${JSON.stringify(
    pages.map((p) => p.slug),
    null,
    2,
  )}\n`,
);

// 1. Emit client bundle JSON
writeFileSync(join(GENERATED_DIR, "docs-data.json"), `${JSON.stringify(pages, null, 2)}\n`);

// The policy uses the same prose without loading the documentation framework.
const privacy = pages.find((page) => page.slug === "privacy");
if (!privacy) throw new Error("Missing privacy policy");
const [intro, ...sectionsText] = privacy.body.split("\n\n## ");
const policy = {
  description: privacy.description,
  intro,
  sections: sectionsText.map((section) => {
    const [heading, ...paragraphs] = section.split("\n\n");
    return { heading, paragraphs };
  }),
};
writeFileSync(join(GENERATED_DIR, "privacy.json"), `${JSON.stringify(policy, null, 2)}\n`);

// 2. Emit flat per-page Markdown files at /docs/<slug>.md
for (const page of pages) {
  const md = `# ${page.title}\n\n> ${page.description}\n\n${page.body}\n`;
  writeFileSync(join(PUBLIC_DOCS_DIR, `${page.slug}.md`), md);
}

// Build a public, static Fumadocs index with heading-level destinations.
function searchContent(body: string) {
  const data = structure(body, [remarkGfm]);
  // Keep native page/heading ranking. Split long prose at sentence boundaries
  // so later matches stay searchable without displaying whole paragraphs.
  data.contents = data.contents.flatMap((item) => {
    if (item.table) return [item];
    const prose = item.content
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replaceAll("**", "")
      .replaceAll("`", "");
    if (prose.length <= 145) return [{ ...item, content: prose }];
    return prose.split(/(?<=[.!?])\s+(?=[A-Z])/).map((content) => ({ ...item, content }));
  });
  return data;
}

const search = createSearchAPI("advanced", {
  indexes: pages.map(({ slug, title, description, url, body }) => ({
    id: slug,
    title,
    description,
    url,
    structuredData: searchContent(body),
  })),
});
writeFileSync(
  join(PUBLIC_DOCS_DIR, "search-index.json"),
  `${JSON.stringify(await search.export())}\n`,
);

// 4. Emit llms.txt
const llmsTxt = [
  "# Auth (https://auth.amansanoj.com)",
  "",
  "> Independent identity and authorization infrastructure for the Aman Sanoj product ecosystem.",
  "",
  "## Documentation",
  "",
  ...pages.map(
    (p) => `- [${p.title}](https://auth.amansanoj.com/docs/${p.slug}.md): ${p.description}`,
  ),
  "",
  "## Discovery & Specifications",
  "",
  "- [Full Corpus](https://auth.amansanoj.com/llms-full.txt): Complete documentation corpus.",
  "- [OIDC Discovery](https://auth.amansanoj.com/.well-known/openid-configuration): OpenID Connect provider metadata.",
  "- [OAuth AS Metadata](https://auth.amansanoj.com/.well-known/oauth-authorization-server): RFC 8414 authorization server metadata.",
  "- [JWKS](https://auth.amansanoj.com/api/auth/jwks): Public JSON Web Key Set.",
  "",
].join("\n");
writeFileSync(join(PUBLIC_DIR, "llms.txt"), llmsTxt);

// 5. Emit llms-full.txt
const llmsFull = pages
  .map((p) => `# ${p.title} (https://auth.amansanoj.com${p.url})\n\n${p.description}\n\n${p.body}`)
  .join("\n\n---\n\n");
writeFileSync(join(PUBLIC_DIR, "llms-full.txt"), `${llmsFull}\n`);

// 6. Emit sitemap.xml
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.map((p) => `  <url><loc>https://auth.amansanoj.com${p.url}</loc></url>`),
  "  <url><loc>https://auth.amansanoj.com/privacy</loc></url>",
  "</urlset>",
  "",
].join("\n");
writeFileSync(join(PUBLIC_DIR, "sitemap.xml"), sitemap);

console.log(`Built ${pages.length} documentation pages from content/docs/*.md`);
