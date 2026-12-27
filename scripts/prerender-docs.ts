import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

interface DocPage {
  slug: string;
  url: string;
  title: string;
  description: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const DIST_CLIENT = join(process.cwd(), "dist/client");
const DIST_SSR = join(process.cwd(), "dist/ssr");
const DOCS_DATA_PATH = join(process.cwd(), "src/client/generated/docs-data.json");

const template = readFileSync(join(DIST_CLIENT, "index.html"), "utf8");
const pages = JSON.parse(readFileSync(DOCS_DATA_PATH, "utf8")) as DocPage[];

const { renderDocRoute } = (await import(
  pathToFileURL(join(DIST_SSR, "entry-prerender.js")).href
)) as { renderDocRoute: (url: string) => string };

mkdirSync(join(DIST_CLIENT, "docs"), { recursive: true });

for (const page of pages) {
  const rendered = renderDocRoute(page.url);
  const fullTitle = `${page.title} | Auth documentation`;
  const canonicalUrl = `https://auth.amansanoj.com${page.url}`;

  const html = template
    .replace('<div id="root"></div>', `<div id="root">${rendered}</div>`)
    .replace(/<title>.*?<\/title>/, `<title>${escapeHtml(fullTitle)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeHtml(page.description)}" />`,
    )
    .replace("</head>", `  <meta name="robots" content="index, follow" />\n  </head>`);

  if (page.slug === "overview") {
    writeFileSync(join(DIST_CLIENT, "docs.html"), html);
  }
  writeFileSync(join(DIST_CLIENT, "docs", `${page.slug}.html`), html);
}

rmSync(DIST_SSR, { recursive: true, force: true });
console.log(`Prerendered ${pages.length} documentation pages into dist/client/docs*`);
