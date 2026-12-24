import assert from "node:assert/strict";
import { chromium } from "playwright";
import pages from "../src/client/generated/docs-data.json";

// Run against a local production build, e.g. bun tests/docs-browser.ts http://localhost:8787
export async function checkDocs(origin: string) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const base = "https://auth.amansanoj.com";
    const index = await page.request.get(`${origin}/llms.txt`);
    const corpus = await page.request.get(`${origin}/llms-full.txt`);
    const sitemap = await page.request.get(`${origin}/sitemap.xml`);
    for (const resource of [index, corpus, sitemap]) {
      assert.equal(resource.status(), 200);
      assert.doesNotMatch(resource.headers()["content-type"], /text\/html/);
    }
    for (const doc of pages) {
      const response = await page.goto(origin + doc.url, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, doc.url);
      assert.equal(await page.locator("#nd-page h1").textContent(), doc.title);
      await page.waitForFunction(
        (description) =>
          document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ===
          description,
        doc.description,
      );
      assert.equal(
        await page.locator('link[rel="canonical"]').getAttribute("href"),
        base + doc.url,
      );
      assert.ok((await index.text()).includes(`${base}/docs/${doc.slug}.md`));
      assert.ok((await corpus.text()).includes(doc.body));
      assert.ok((await sitemap.text()).includes(`<loc>${base}${doc.url}</loc>`));
      const ids = await page
        .locator("#nd-page h2, #nd-page h3")
        .evaluateAll((nodes) => nodes.map((n) => n.id));
      assert.deepEqual(
        ids,
        doc.headings.map((h) => h.id),
        doc.url,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        doc.url,
      );
      const markdown = await page.request.get(`${origin}/docs/${doc.slug}.md`);
      assert.equal(markdown.status(), 200);
      assert.ok((await markdown.text()).includes(doc.body));
    }
    await page.keyboard.press("Control+k");
    const search = page.getByPlaceholder("Search Auth documentation…");
    await search.fill("zznomatcheszz");
    await page.getByText("No results found").waitFor();
    await page.keyboard.press("Escape");
    await search.waitFor({ state: "hidden" });
    await page.keyboard.press("Control+k");
    await search.fill("passkeys");
    await page
      .getByRole("dialog")
      .getByText("Passkeys and security keys", { exact: true })
      .first()
      .waitFor();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/docs/authentication-methods#passkeys-and-security-keys");
    await page.locator("#passkeys-and-security-keys").waitFor();
    await page.goto(`${origin}/privacy`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Privacy policy", exact: true }).waitFor();
    assert.equal(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
      `${base}/privacy`,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${origin}/docs`, { waitUntil: "networkidle" });
    assert.equal(
      await page.locator("#nd-sidebar a", { hasText: "Sign in" }).count(),
      0,
      "Docs sidebar must not contain a Sign in link",
    );
    const sidebarHeadingColor = await page
      .locator("#nd-sidebar p")
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    const expectedGold = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--brand-gold-ink)";
      document.body.appendChild(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    assert.equal(
      sidebarHeadingColor,
      expectedGold,
      "Docs sidebar subheadings must use secondary gold (--brand-gold-ink)",
    );
    assert.deepEqual(errors, []);
    console.log(
      `Verified ${pages.length} documentation pages, Markdown exports and keyboard search.`,
    );
  } finally {
    await browser.close();
  }
}
if (import.meta.main) await checkDocs(process.argv[2] ?? "http://localhost:8787");
