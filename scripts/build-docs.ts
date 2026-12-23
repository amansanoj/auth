import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface DocHeading {
  level: 2 | 3;
  text: string;
  id: string;
}

interface DocPage {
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

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s-]/g, "")
    .trim()
    .replaceAll(/\s+/g, "-");
}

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

  const headings: DocHeading[] = [];
  for (const line of body.split("\n")) {
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      headings.push({ level: 2, text, id: slugifyHeading(text) });
    } else if (line.startsWith("### ")) {
      const text = line.slice(4).trim();
      headings.push({ level: 3, text, id: slugifyHeading(text) });
    }
  }

  return { slug, title, description, body, headings };
}

const files = readdirSync(CONTENT_DIR)
  .filter((f) => f.endsWith(".md"))
  .sort();

const pages: DocPage[] = files.map((file) =>
  parseMarkdownFile(file, readFileSync(join(CONTENT_DIR, file), "utf8")),
);

// 1. Emit client bundle JSON
writeFileSync(join(GENERATED_DIR, "docs-data.json"), `${JSON.stringify(pages, null, 2)}\n`);

// 2. Emit flat per-page Markdown files at /docs/<slug>.md
for (const page of pages) {
  const md = `# ${page.title}\n\n> ${page.description}\n\n${page.body}\n`;
  writeFileSync(join(PUBLIC_DOCS_DIR, `${page.slug}.md`), md);
}

// 3. Emit search index
const searchIndex = pages.map((p) => ({
  slug: p.slug,
  title: p.title,
  description: p.description,
  text: p.body
    .replaceAll(/[#`*>\-|]/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim(),
}));
writeFileSync(
  join(PUBLIC_DOCS_DIR, "search-index.json"),
  `${JSON.stringify(searchIndex, null, 2)}\n`,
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
  .map(
    (p) =>
      `# ${p.title} (https://auth.amansanoj.com/docs/${p.slug})\n\n${p.description}\n\n${p.body}`,
  )
  .join("\n\n---\n\n");
writeFileSync(join(PUBLIC_DIR, "llms-full.txt"), `${llmsFull}\n`);

// 6. Emit sitemap.xml
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  "  <url><loc>https://auth.amansanoj.com/docs</loc></url>",
  ...pages.map((p) => `  <url><loc>https://auth.amansanoj.com/docs/${p.slug}</loc></url>`),
  "  <url><loc>https://auth.amansanoj.com/privacy</loc></url>",
  "</urlset>",
  "",
].join("\n");
writeFileSync(join(PUBLIC_DIR, "sitemap.xml"), sitemap);

console.log(`Built ${pages.length} documentation pages from content/docs/*.md`);
