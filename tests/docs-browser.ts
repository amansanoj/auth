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
    for (const doc of pages) {
      const response = await page.goto(origin + doc.url, { waitUntil: "domcontentloaded" });
      assert.equal(response?.status(), 200, doc.url);
      assert.equal(await page.locator("#nd-page h1").textContent(), doc.title);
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
    assert.deepEqual(errors, []);
    console.log(
      `Verified ${pages.length} documentation pages, Markdown exports and keyboard search.`,
    );
  } finally {
    await browser.close();
  }
}
if (import.meta.main) await checkDocs(process.argv[2] ?? "http://localhost:8787");
