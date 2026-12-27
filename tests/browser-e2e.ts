import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { getPlatformProxy } from "wrangler";
import type { Env } from "../src/env";
import { checkDocs } from "./docs-browser";

import { checkMfa, checkPasswordSignIn } from "./signin-browser";

const PORT = 8799;
const BASE_URL = `http://localhost:${PORT}`;

async function waitForServer(url: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server at ${url} did not become ready in ${timeoutMs}ms`);
}

async function generatePkce() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = btoa(String.fromCharCode(...verifierBytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return { verifier, challenge };
}

const wranglerProc = spawn(
  "bunx",
  ["wrangler", "dev", "--local", "--env", "e2e", "--port", String(PORT)],
  { stdio: "pipe" },
);

const platform = await getPlatformProxy<Env>({ configPath: "./wrangler.jsonc" });
let ownerId = "";
let clientId = "";

const browser = await chromium.launch({ headless: true });

try {
  await waitForServer(`${BASE_URL}/health`);

  // Local synthetic OAuth callback server
  let lastCallbackUrl = "";
  const callbackServer = Bun.serve({
    port: 0,
    fetch(req) {
      lastCallbackUrl = req.url;
      return new Response("<html><body><h1>Callback OK</h1></body></html>", {
        headers: { "content-type": "text/html" },
      });
    },
  });
  const redirectUri = `http://localhost:${callbackServer.port}/callback`;

  try {
    // Seed owner + OAuth client via local worker API
    const signupRes = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({
        name: "E2E Owner",
        email: "e2e-owner@example.com",
        password: "correct-horse-battery-staple-99",
      }),
    });
    const signupBody = await signupRes.text();
    assert.equal(signupRes.status, 200, `Owner signup failed: ${signupBody}`);
    const signupJson = JSON.parse(signupBody) as { user: { id: string } };
    ownerId = signupJson.user.id;
    const ownerCookie = (signupRes.headers.get("set-cookie") ?? "").split(";")[0];

    const clientRes = await fetch(`${BASE_URL}/api/admin/clients`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: ownerCookie,
        origin: BASE_URL,
      },
      body: JSON.stringify({
        name: "Parts E2E App",
        clientType: "public",
        redirectUris: [redirectUri],
        scopes: ["openid", "profile", "email"],
      }),
    });
    assert.equal(clientRes.status, 201, "Client creation failed");
    const clientJson = (await clientRes.json()) as { client: { clientId: string } };
    clientId = clientJson.client.clientId;

    await checkPasswordSignIn(browser, BASE_URL);
    await checkDocs(BASE_URL);

    // 1. Responsive + Theme + Axe checks across viewports
    const context = await browser.newContext();
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const viewports = [320, 375, 390, 768, 1024, 1440];
    for (const width of viewports) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of ["/sign-in", "/docs", "/privacy"]) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        assert.equal(overflow, false, `Horizontal overflow on ${route} at ${width}px`);
      }
    }

    // Axe audit in Light & Dark themes
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of ["/sign-in", "/register", "/docs", "/privacy"]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
      for (const theme of ["Light", "Dark"] as const) {
        await page.click('button[aria-label="Options"]');
        await page.getByRole("menuitemradio", { name: theme }).click();
        await page.keyboard.press("Escape");
        await page.waitForTimeout(100);
        const axe = await new AxeBuilder({ page }).analyze();
        const serious = axe.violations.filter(
          (v) => v.impact === "critical" || v.impact === "serious",
        );
        assert.equal(
          serious.length,
          0,
          `Axe violations on ${route} (${theme}): ${JSON.stringify(serious.map((v) => v.id))}`,
        );
      }
    }

    // 1b. Interaction parity & eyebrow removal checks on /sign-in
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/sign-in`, { waitUntil: "networkidle" });
    const headerChildren = await page.evaluate(() => {
      const header = document.querySelector(".auth-form header");
      return header ? Array.from(header.children).map((el) => el.tagName.toLowerCase()) : [];
    });
    assert.equal(
      headerChildren[0],
      "h1",
      `Expected h1 first in auth header, got ${headerChildren}`,
    );

    await page.hover('header a[aria-label="Documentation"]');
    const docsDecoration = await page.evaluate(() => {
      const el = document.querySelector('header a[aria-label="Documentation"]');
      return el ? getComputedStyle(el).textDecorationLine : "";
    });
    assert.equal(docsDecoration, "none", "Header Docs link must not have underline on hover");

    // 1c. Documentation network isolation & sidebar icons proof (zero auth/account/admin requests)
    const docsContext = await browser.newContext();
    try {
      const docsPage = await docsContext.newPage();
      const blockedApiCalls: string[] = [];
      await docsPage.route(/\/api\/(auth|account|admin)(\/|$)/, (route) => {
        blockedApiCalls.push(route.request().url());
        return route.abort();
      });
      await docsPage.goto(`${BASE_URL}/docs`, { waitUntil: "networkidle" });
      await docsPage.locator("#nd-sidebar").waitFor();
      const sidebarIconCount = await docsPage.locator("#nd-sidebar a svg").count();
      assert.ok(
        sidebarIconCount >= 13,
        `Expected Phosphor icons on docs sidebar items, got ${sidebarIconCount}`,
      );
      await docsPage.goto(`${BASE_URL}/docs/oauth-oidc`, { waitUntil: "networkidle" });
      assert.equal(
        blockedApiCalls.length,
        0,
        `Docs must not issue auth/account/admin requests, saw: ${blockedApiCalls.join(", ")}`,
      );
      assert.equal(
        await docsPage.locator('button[aria-label="Sign out"]').count(),
        0,
        "Docs must not render Sign out controls",
      );
    } finally {
      await docsContext.close();
    }

    // 1d. Prerendered documentation works with JavaScript completely disabled
    const noJsContext = await browser.newContext({ javaScriptEnabled: false });
    try {
      const noJsPage = await noJsContext.newPage();
      for (const docRoute of ["/docs", "/docs/oauth-oidc"]) {
        const res = await noJsPage.goto(`${BASE_URL}${docRoute}`, {
          waitUntil: "domcontentloaded",
        });
        assert.equal(res?.status(), 200, `Expected HTTP 200 for ${docRoute} with JS disabled`);
        const bodyText = await noJsPage.locator("body").innerText();
        assert.ok(
          !bodyText.includes("Loading page") && !bodyText.includes("Checking your session"),
          `Prerendered ${docRoute} must not show loading text`,
        );
        const heading = await noJsPage.locator("article h1").innerText();
        assert.ok(heading.trim().length > 0, `Expected prerendered h1 on ${docRoute}`);
        const iconCount = await noJsPage.locator("#nd-sidebar a svg").count();
        assert.ok(iconCount >= 13, `Expected prerendered sidebar icons on ${docRoute}`);
      }
    } finally {
      await noJsContext.close();
    }

    await page.hover("a.form-link");
    const formLinkDecoration = await page.evaluate(() => {
      const el = document.querySelector("a.form-link");
      return el ? getComputedStyle(el).textDecorationLine : "";
    });
    assert.equal(
      formLinkDecoration,
      "underline",
      "Prose/form utility link must underline on hover",
    );

    // 2. Real browser OAuth 2.1 login + server-verified consent + PKCE exchange
    const pkce = await generatePkce();
    const authUrl = new URL(`${BASE_URL}/api/auth/oauth2/authorize`);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", "openid profile email");
    authUrl.searchParams.set("code_challenge", pkce.challenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("state", "e2e-state-1");

    await page.goto(authUrl.toString(), { waitUntil: "networkidle" });
    assert.ok(page.url().includes("/sign-in"), `Expected redirect to /sign-in, got ${page.url()}`);

    await page.fill("#signin-email", "e2e-owner@example.com");
    await page.fill("#signin-password", "correct-horse-battery-staple-99");
    await page.click('button[type="submit"]');
    await page.getByRole("heading", { name: "Authorize application" }).waitFor({ timeout: 10000 });

    // Verify server-verified client name is rendered on consent screen
    await page.waitForSelector('text="Parts E2E App"');
    const consentAxe = await new AxeBuilder({ page }).analyze();
    assert.equal(
      consentAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious").length,
      0,
      "Axe violations on /consent",
    );
    if (process.env.CAPTURE_SCREENSHOTS === "1") {
      const outDir =
        "/Users/aman/.gemini/antigravity/brain/8082ebe6-8866-42c3-9c7c-c39bd115c596/screenshots";
      await page.click('button[aria-label="Options"]');
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${outDir}/v3-after-consent-light-1440.png` });
    }

    await page.click('button:has-text("Approve")');
    await page.waitForURL((u) => u.href.startsWith(redirectUri), { timeout: 10000 });
    const cbUrl = new URL(lastCallbackUrl);
    const code = cbUrl.searchParams.get("code");
    assert.ok(code, "Expected authorization code in callback");
    assert.equal(cbUrl.searchParams.get("state"), "e2e-state-1");

    const tokenRes = await fetch(`${BASE_URL}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code: code as string,
        redirect_uri: redirectUri,
        code_verifier: pkce.verifier,
      }).toString(),
    });
    assert.equal(tokenRes.status, 200, "PKCE token exchange failed");

    // 3. Virtual WebAuthn passkey registration & passkey sign-in
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
      },
    });

    await page.goto(`${BASE_URL}/security`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Add passkey" }).click();
    await page.fill("#passkey-name", "Virtual E2E Key");
    await page.click('button:has-text("Create passkey")');
    await page.waitForSelector('text="Virtual E2E Key"', { timeout: 10000 });

    // Sign out and sign in using the virtual passkey
    await page.click('button:has-text("Sign out")');
    await page.waitForURL((u) => u.pathname === "/sign-in");
    let passkeyPosts = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url() === `${BASE_URL}/api/auth/passkey/verify-authentication`
      )
        passkeyPosts++;
    });
    await page.click('button:has-text("Sign in with passkey")');
    await page.waitForURL((u) => u.pathname === "/", { timeout: 10000 });
    await page.locator("#nd-sidebar").waitFor();

    const navGroupLabels = await page.locator("#nd-sidebar p").count();
    assert.ok(
      navGroupLabels >= 3,
      `Expected gold sidebar section headings (Account, Access, Administration), got ${navGroupLabels}`,
    );

    if (process.env.CAPTURE_SCREENSHOTS === "1") {
      const outDir =
        "/Users/aman/.gemini/antigravity/brain/8082ebe6-8866-42c3-9c7c-c39bd115c596/screenshots";
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.click('button[aria-label="Options"]');
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      for (const [route, name] of [
        ["/", "overview"],
        ["/profile", "profile"],
        ["/security", "security"],
        ["/sessions", "sessions"],
        ["/applications", "applications"],
        ["/activity", "activity"],
        ["/admin", "admin-overview"],
        ["/admin/users", "admin-users"],
        ["/admin/clients", "admin-clients"],
        ["/admin/resources", "admin-resources"],
        ["/admin/audit", "admin-audit"],
        ["/admin/settings", "admin-settings"],
      ] as const) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${outDir}/v4-after-${name}-light-1440.png` });
      }
      await page.click('button[aria-label="Options"]');
      await page.getByRole("menuitemradio", { name: "Dark" }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
      for (const [route, name] of [
        ["/", "overview"],
        ["/admin", "admin-overview"],
        ["/admin/users", "admin-users"],
        ["/admin/resources", "admin-resources"],
      ] as const) {
        await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${outDir}/v4-after-${name}-dark-1440.png` });
      }
      await page.click('button[aria-label="Options"]');
      await page.getByRole("menuitemradio", { name: "Light" }).click();
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${outDir}/v4-after-overview-light-375.png` });
      await page.goto(`${BASE_URL}/admin/users`, { waitUntil: "networkidle" });
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${outDir}/v4-after-admin-users-light-375.png` });
      await page.setViewportSize({ width: 1440, height: 900 });
    }

    await page.locator("#nd-sidebar").waitFor();
    assert.equal(passkeyPosts, 1);
    // The virtual device auto-approves all autofill requests. Disconnect it
    // before choosing a password on this same account.
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
    // Signed-in user visiting /sign-in must redirect to /
    await page.goto(`${BASE_URL}/sign-in`, { waitUntil: "networkidle" });
    await page.locator("#nd-sidebar").waitFor({ timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, "/");

    // Real 853x853 WebP profile picture upload, interactive crop/drag, reload persistence, and removal
    await page.goto(`${BASE_URL}/profile`, { waitUntil: "networkidle" });
    await page
      .locator('input[type="file"][aria-label="Choose profile picture"]')
      .setInputFiles("tests/fixtures/avatar-853.webp");
    const cropCanvas = page.locator('canvas[aria-label="Profile picture crop preview"]');
    await cropCanvas.waitFor({ timeout: 10000 });
    await page.locator("#avatar-zoom").fill("1.5");
    const box = await cropCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 - 15);
      await page.mouse.up();
    }
    const avatarSave = page.waitForResponse(
      (res) => res.url() === `${BASE_URL}/api/account/avatar` && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save picture" }).click();
    assert.equal((await avatarSave).status(), 200);
    await page.reload({ waitUntil: "networkidle" });
    const profileImg = page.locator('img[alt="E2E Owner"]').first();
    await profileImg.waitFor({ timeout: 10000 });
    assert.ok(
      await profileImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
      "Uploaded WebP avatar must render after page reload",
    );
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    assert.ok(
      await page
        .locator('img[alt="E2E Owner"]')
        .first()
        .evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
      "Uploaded avatar must render on Overview",
    );
    await page.goto(`${BASE_URL}/admin/users`, { waitUntil: "networkidle" });
    assert.ok(
      await page
        .locator('img[alt="E2E Owner"]')
        .first()
        .evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
      "Uploaded avatar must render in Admin Users directory",
    );
    await page.goto(`${BASE_URL}/profile`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.locator('img[alt="E2E Owner"]').waitFor({ state: "detached", timeout: 10000 });

    await page.goto(`${BASE_URL}/admin/resources`);
    await page.getByText("Parts MCP", { exact: true }).waitFor();
    await page.goto(`${BASE_URL}/admin/clients`);
    await page.getByText("Parts E2E App", { exact: true }).waitFor();
    await page.goto(`${BASE_URL}/admin/users`);
    await page.getByText("e2e-owner@example.com", { exact: true }).waitFor();
    await page.goto(`${BASE_URL}/admin/settings`);
    await page.getByText("Registration policy", { exact: true }).waitFor();
    const adminAxe = await new AxeBuilder({ page }).analyze();
    assert.equal(
      adminAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious").length,
      0,
      "Axe violations on /admin/settings",
    );
    await page.setViewportSize({ width: 375, height: 812 });
    const menu = page.getByRole("button", { name: "Open Sidebar" });
    await menu.press("Enter");
    await page.locator("#nd-sidebar-mobile").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("#nd-sidebar-mobile").waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/applications`);
    await page.getByText("Parts E2E App", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.goto(`${BASE_URL}/security`);
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove passkey" }).click();
    await page.getByText("Passkey removed.", { exact: true }).waitFor();
    await checkMfa(page, BASE_URL);
    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join("; ")}`);
    console.log("Browser E2E + Axe + WebAuthn Virtual Authenticator suite passed!");
  } finally {
    callbackServer.stop();
  }
} finally {
  await browser.close();
  if (clientId) {
    await platform.env.DB.prepare("DELETE FROM oauth_client WHERE client_id = ?")
      .bind(clientId)
      .run();
  }
  if (ownerId) {
    await platform.env.DB.prepare("DELETE FROM user WHERE id = ?").bind(ownerId).run();
  }
  await platform.dispose();
  wranglerProc.kill();
}
