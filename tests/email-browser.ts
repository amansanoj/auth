import assert from "node:assert/strict";
import { chromium } from "playwright";
import { getPlatformProxy } from "wrangler";
import type { Env } from "../src/env";
import { clearCapturedTestEmails, getCapturedTestEmails } from "../src/lib/email";
import { createApp } from "../src/worker";

// Run Hono in process so the local mail sink needs no public HTTP endpoint.
const platform = await getPlatformProxy<Env>({ configPath: "./wrangler.jsonc" });
const browser = await chromium.launch();
const app = createApp();
const email = "browser-email@example.com";
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return app.fetch(req, env);
    const filename = /^\/(assets\/[\w.-]+|theme-init\.js|favicon-(light|dark)\.svg)$/.test(path)
      ? path
      : "/index.html";
    return new Response(Bun.file(`dist/client${filename}`));
  },
});
const origin = server.url.origin;
const env: Env = {
  DB: platform.env.DB,
  ENVIRONMENT: "test",
  AUTH_BASE_URL: origin,
  BETTER_AUTH_SECRET: crypto.randomUUID(),
  REGISTRATION_POLICY: "owner_only",
  OWNER_BOOTSTRAP_EMAIL: email,
};
function mailLink() {
  const mail = getCapturedTestEmails().at(-1);
  assert.ok(mail && mail.to === email);
  const link = mail.text.split(/\s+/).find((s) => s.startsWith(`${origin}/api/auth/`));
  assert.ok(link);
  clearCapturedTestEmails();
  return link;
}
let id = "";
try {
  const page = await browser.newPage({ baseURL: origin });
  page.setDefaultTimeout(12000);
  await page.goto("/register");
  await page.fill("#reg-name", "Browser test");
  await page.fill("#reg-email", email);
  await page.fill("#reg-password", "example-password-for-browser-tests");
  const signup = page.waitForResponse(`${origin}/api/auth/sign-up/email`);
  await page.press("#reg-password", "Enter");
  const res = await signup;
  assert.equal(res.status(), 200);
  id = (await res.json()).user.id;
  await page.context().clearCookies();
  clearCapturedTestEmails();
  await page.goto("/verify-email");
  await page.fill("#verify-email", email);
  await page.press("#verify-email", "Enter");
  await page.getByText(/If an unverified account/).waitFor();
  await page.goto(mailLink());
  await page.getByRole("heading", { name: "Continue to Auth" }).waitFor();
  await page.goto("/forgot-password");
  await page.fill("#forgot-email", email);
  await page.press("#forgot-email", "Enter");
  await page.getByText(/If an account exists/).waitFor();
  const reset = mailLink();
  await page.goto(reset);
  await page.fill("#reset-password", "second-example-password-for-browser-tests");
  await page.press("#reset-password", "Enter");
  await page.getByText("Your password has been updated.").waitFor();
  await page.goto(reset);
  await page.getByRole("heading", { name: "Reset link unavailable" }).waitFor();
  await page.goto("/verify-email?error=INVALID_TOKEN");
  await page.getByRole("alert").waitFor();
  console.log(
    "Browser registration, resend, verification, reset, consumed and invalid links passed.",
  );
} finally {
  server.stop(true);
  await browser.close();
  if (id)
    await platform.env.DB.prepare("DELETE FROM user WHERE id = ? AND email = ?")
      .bind(id, email)
      .run();
  await platform.dispose();
}
