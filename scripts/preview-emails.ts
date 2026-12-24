// bun scripts/preview-emails.ts [output directory] [--assets]
// Offline. Regenerate the two transparent raster marks with --assets after Brand updates.
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { emailMessage, renderTransactionalEmail } from "../src/lib/email";

const output = process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "dist/email-previews";
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ locale: "en-GB" });
  if (process.argv.includes("--assets")) {
    const svg = await readFile("node_modules/@amansanoj/brand/assets/logo.svg", "utf8");
    for (const dark of [false, true]) {
      await page.setContent(
        `<style>body{margin:0}</style>${dark ? svg.replaceAll("#263450", "#afbdd9") : svg}`,
      );
      await page
        .locator("svg")
        .screenshot({ path: `public/as-email${dark ? "-dark" : ""}.png`, omitBackground: true });
    }
  }
  const base = "https://auth.amansanoj.com/api/auth";
  const recipient = "reader@example.test";
  const verify = `${base}/verify-email?token=preview-${"sample".repeat(36)}&callbackURL=%2Fverify-email`;
  const source = (path: string) => new Request(`${base}/${path}`, { method: "POST" });
  const messages = {
    verify: emailMessage.verify(recipient, verify, source("sign-up/email")),
    resend: emailMessage.verify(recipient, verify, source("send-verification-email")),
    newAddress: emailMessage.verify("new.address@example.test", verify, new Request(verify)),
    reset: emailMessage.reset(
      recipient,
      `${base}/reset-password/preview-only?callbackURL=%2Freset-password`,
    ),
    change: emailMessage.change(recipient, verify, "new.address@example.test"),
  };
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    return ["/as-email.png", "/as-email-dark.png"].includes(path)
      ? route.fulfill({ path: `public${path}` })
      : route.abort();
  });
  for (const [name, message] of Object.entries(messages)) {
    const { html, text } = renderTransactionalEmail(message);
    const file = join(output, name);
    await Bun.write(`${file}.html`, html);
    await Bun.write(`${file}.txt`, text);
    for (const width of [375, 1000]) {
      await page.setViewportSize({ width, height: 660 });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.setContent(html);
        const valid = await page.evaluate((url) => {
          const links = Array.from(document.links);
          if (links.length !== 2 || links.some((link) => link.getAttribute("href") !== url))
            return false;
          if (document.body.innerText.includes("preview-")) return false;
          const logo = Array.from(document.images).filter((img) => img.offsetWidth);
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            logo.length === 1 &&
            logo[0].naturalWidth > 0
          );
        }, message.actionUrl);
        if (!valid) throw new Error(`Check ${name} at ${width}px in ${colorScheme} mode`);
        await page.screenshot({ fullPage: true, path: `${file}-${width}-${colorScheme}.png` });
      }
    }
    await page.setViewportSize({ width: 320, height: 660 });
    // Exercise an inbox that discards the style block and blocks external images.
    await page.setContent(
      html.replace(/<style>[\s\S]*?<\/style>/, "").replaceAll(/<img [^>]*>/g, ""),
    );
    if (
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth > innerWidth ||
          document.links.length !== 2 ||
          !document.body.innerText.includes("Auth"),
      )
    )
      throw new Error(`Inline fallback failed in ${name}`);
    await page.screenshot({ fullPage: true, path: `${file}-320-inline.png` });
    await page.addStyleTag({
      content: "img {display:none!important} h1,p,a,td {font-size: 24px!important}",
    });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw new Error(`Large text overflow in ${name}`);
  }
} finally {
  await browser.close();
}
