import assert from "node:assert/strict";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import type { Browser, Page } from "playwright";

const password = "correct-horse-battery-staple-99";
const email = "e2e-owner@example.com";
const account = (page: Page) => page.getByRole("navigation", { name: "Account sections" });

async function submitPassword(page: Page, credential = password) {
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", credential);
  await page.press("#signin-password", "Enter");
}

export async function checkPasswordSignIn(browser: Browser, origin: string) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let submissions = 0;
    page.on("request", (req) => {
      if (req.method() === "POST" && req.url() === `${origin}/api/auth/sign-in/email`)
        submissions++;
    });
    // Starting at / matters. It primes the guard with a signed-out session.
    await page.goto(origin);
    await page.waitForURL(`${origin}/sign-in`);
    await submitPassword(page);
    // A change of URL alone misses the original brief bounce back to sign-in.
    await account(page).waitFor();
    assert.equal(page.url(), `${origin}/`);
    assert.equal(submissions, 1);
    await page.reload();
    await account(page).waitFor();
    await page.getByRole("link", { name: "Security", exact: true }).first().click();
    await page.waitForURL(`${origin}/security`);
    await page.goBack();
    await page.waitForURL(`${origin}/`);
    await page.goForward();
    await page.waitForURL(`${origin}/security`);
    const tab = await context.newPage();
    await tab.goto(`${origin}/profile`);
    await account(tab).waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator("#signin-email").waitFor();
    await tab.locator("#signin-email").waitFor({ timeout: 10000 });
    await tab.close();

    await page.goto(`${origin}/sessions`);
    await submitPassword(page);
    await account(page).waitFor();
    assert.equal(page.url(), `${origin}/sessions`);
    assert.equal(submissions, 2);
    const response = await context.request.get(`${origin}/api/auth/get-session`);
    assert.ok((await response.json()).user);
    await context.clearCookies();
    await page.reload();
    await page.locator("#signin-email").waitFor();
    assert.equal(await account(page).count(), 0);

    await page.goto(`${origin}/sign-in`);
    await submitPassword(page, "wrong-password-example");
    await page.locator("#signin-error").waitFor();
    assert.equal(await account(page).count(), 0);
    await page.route("**/api/auth/get-session", (route) => route.abort(), { times: 1 });
    await page.goto(`${origin}/profile`);
    await page.getByRole("button", { name: "Try again" }).click();
    await page.locator("#signin-email").waitFor();
    assert.equal(await account(page).count(), 0);
    await page.goto(`${origin}/consent`);
    await page.getByRole("heading", { name: "Request unavailable" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Approve" }).count(), 0);
    await page.goto(`${origin}/error?error=access_denied`);
    await page.getByRole("heading", { name: "Access declined" }).waitFor();
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await page.locator("#signin-password").waitFor();

    // Simulate a dismissed WebAuthn prompt without touching a physical authenticator.
    const passkey = page.getByRole("button", { name: "Sign in with passkey" });
    if (await passkey.isVisible()) {
      await page.evaluate(() => {
        Object.defineProperty(navigator.credentials, "get", {
          value: async () => {
            throw new DOMException("Cancelled", "NotAllowedError");
          },
        });
      });
      await passkey.click();
      await page.getByText(/Passkey sign-in didn’t finish/).waitFor();
      assert.ok(await page.getByRole("button", { name: "Sign in with password" }).isEnabled());
    }
    await page.addInitScript(() => {
      Object.defineProperty(window, "PublicKeyCredential", { value: undefined });
    });
    await page.goto(`${origin}/sign-in`);
    await page.locator("#signin-password").waitFor();
    assert.equal(await passkey.count(), 0);
    assert.ok(await page.getByRole("button", { name: "Sign in with password" }).isEnabled());
    console.log(
      "Single-submit sign-in, refresh, history, deep link, multi-tab sign-out and failure handling passed.",
    );
  } finally {
    await context.close();
  }
}

export async function checkMfa(page: Page, origin: string) {
  await page.goto(`${origin}/security`);
  await page.getByRole("button", { name: "Set up authenticator", exact: true }).click();
  await page.fill("#totp-enable-pw", password);
  const enrollment = page.waitForResponse(`${origin}/api/auth/two-factor/enable`);
  await page.press("#totp-enable-pw", "Enter");
  const { totpURI, backupCodes } = await (await enrollment).json();
  const secret = new URL(totpURI).searchParams.get("secret");
  assert.ok(secret);
  const otp = createOTP(base32.decode(secret));
  await page.fill("#totp-verify-code", await otp.totp());
  await page.press("#totp-verify-code", "Enter");
  await page.getByText(backupCodes[0], { exact: true }).waitFor();
  for (const mode of ["totp", "recovery"]) {
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.locator("#signin-email").waitFor();
    await page.goto(`${origin}/profile`);
    await submitPassword(page);
    await page.waitForURL((url) => url.pathname === "/two-factor");
    assert.equal(await account(page).count(), 0);
    if (mode === "recovery")
      await page.getByRole("button", { name: "Use a recovery code instead" }).click();
    await page.fill("#mfa-code", mode === "totp" ? await otp.totp() : backupCodes[0]);
    await page.press("#mfa-code", "Enter");
    await account(page).waitFor();
    assert.equal(page.url(), `${origin}/profile`);
  }
  console.log("Authenticator enrollment, TOTP and recovery-code continuations passed.");
}
