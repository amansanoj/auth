import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getPlatformProxy } from "wrangler";
import type { Env } from "../src/env";

const PORT = 8799;
const BASE_URL = `http://localhost:${PORT}`;
const BONES_DIR = resolve("src/client/bones");
const EXPECTED_BONES = [
  "account-overview",
  "account-overview-activity",
  "account-profile",
  "account-security",
  "account-sessions",
  "account-applications",
  "account-activity",
  "admin-overview",
  "admin-users",
  "admin-user-detail",
  "admin-clients",
  "admin-resources",
  "admin-invitations",
  "admin-audit",
  "admin-settings",
  "oauth-consent",
];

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

async function generatePkceChallenge() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const verifier = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function runCommand(cmd: string, args: string[]): Promise<{ code: number; output: string }> {
  return new Promise((resolvePromise) => {
    const proc = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    proc.stdout.on("data", (chunk) => {
      const s = String(chunk);
      output += s;
      process.stdout.write(s);
    });
    proc.stderr.on("data", (chunk) => {
      const s = String(chunk);
      output += s;
      process.stderr.write(s);
    });
    proc.on("close", (code) => resolvePromise({ code: code ?? 1, output }));
  });
}

const wranglerProc = spawn(
  "bunx",
  ["wrangler", "dev", "--local", "--env", "e2e", "--port", String(PORT)],
  { stdio: "pipe" },
);

const platform = await getPlatformProxy<Env>({ configPath: "./wrangler.jsonc" });
let ownerId = "";
let secondUserId = "";
let clientId = "";
let resourceId = "";
let invitationId = "";
let passkeyId = "";
let consentId = "";

try {
  await waitForServer(`${BASE_URL}/health`);

  // Clean up any leftover E2E rows from prior runs so captured bones match a clean state.
  await platform.env.DB.prepare("DELETE FROM invitation WHERE email LIKE '%@example.com'").run();
  await platform.env.DB.prepare(
    "DELETE FROM audit_log WHERE actor_email LIKE '%@example.com'",
  ).run();

  const signupRes = await fetch(`${BASE_URL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE_URL },
    body: JSON.stringify({
      name: "Aman Sanoj",
      email: "e2e-owner@example.com",
      password: "correct-horse-battery-staple-99",
    }),
  });
  const signupBody = await signupRes.text();
  assert.equal(signupRes.status, 200, `Owner signup failed: ${signupBody}`);
  ownerId = (JSON.parse(signupBody) as { user: { id: string } }).user.id;

  const setCookies = signupRes.headers.getSetCookie();
  const cookiePairs = setCookies
    .map((c) => c.split(";")[0]?.trim())
    .filter((c): c is string => Boolean(c));
  const cookieHeader = cookiePairs.join("; ");
  assert.ok(cookiePairs.length > 0, "Expected session cookies from sign-up");

  const secondUserRes = await fetch(`${BASE_URL}/api/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieHeader, origin: BASE_URL },
    body: JSON.stringify({
      name: "Ada Lovelace",
      email: "bones-member@example.com",
      password: "correct-horse-battery-staple-88",
      role: "user",
    }),
  });
  assert.equal(secondUserRes.status, 201, "Second user creation failed");
  secondUserId = ((await secondUserRes.json()) as { user: { id: string } }).user.id;

  passkeyId = crypto.randomUUID();
  await platform.env.DB.prepare(
    "INSERT INTO passkey (id, name, public_key, user_id, credential_id, counter, device_type, backed_up, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      passkeyId,
      "MacBook Pro",
      "bones-public-key",
      ownerId,
      `bones-cred-${passkeyId}`,
      0,
      "multiDevice",
      1,
      Date.now(),
    )
    .run();

  const clientRes = await fetch(`${BASE_URL}/api/admin/clients`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieHeader, origin: BASE_URL },
    body: JSON.stringify({
      name: "Parts",
      uri: "https://parts.amansanoj.com",
      clientType: "public",
      redirectUris: ["http://localhost:43210/callback"],
      scopes: ["openid", "profile", "email"],
    }),
  });
  const clientText = await clientRes.text();
  assert.equal(clientRes.status, 201, `Client creation failed: ${clientText}`);
  clientId = (JSON.parse(clientText) as { client: { clientId: string } }).client.clientId;

  const resourceRes = await fetch(`${BASE_URL}/api/admin/resources`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieHeader, origin: BASE_URL },
    body: JSON.stringify({
      name: "Parts API",
      identifier: "https://parts.amansanoj.com/api",
      allowedScopes: ["parts:read", "parts:write"],
      accessTokenTtl: 900,
      clientIds: [clientId],
    }),
  });
  assert.equal(resourceRes.status, 201, "Resource creation failed");
  resourceId = ((await resourceRes.json()) as { resource: { id: string } }).resource.id;

  consentId = crypto.randomUUID();
  await platform.env.DB.prepare(
    "INSERT INTO oauth_consent (id, client_id, user_id, resources, scopes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      consentId,
      clientId,
      ownerId,
      JSON.stringify(["https://parts.amansanoj.com/api"]),
      JSON.stringify(["openid", "profile", "email", "parts:read", "parts:write"]),
      Date.now(),
      Date.now(),
    )
    .run();

  const inviteRes = await fetch(`${BASE_URL}/api/admin/invitations`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: cookieHeader, origin: BASE_URL },
    body: JSON.stringify({
      email: "bones-invite@example.com",
      role: "user",
      expiresInHours: 24,
    }),
  });
  assert.equal(inviteRes.status, 201, "Invitation creation failed");
  invitationId = ((await inviteRes.json()) as { invitation: { id: string } }).invitation.id;

  const challenge = await generatePkceChallenge();
  const authUrl = new URL(`${BASE_URL}/api/auth/oauth2/authorize`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", "http://localhost:43210/callback");
  authUrl.searchParams.set("scope", "openid profile email");
  authUrl.searchParams.set("state", "bones-state-123");
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "consent");

  const authRes = await fetch(authUrl, {
    headers: { cookie: cookieHeader },
    redirect: "manual",
  });
  const consentLocation = authRes.headers.get("location");
  assert.ok(consentLocation, `Expected redirect to consent, got ${authRes.status}`);
  const consentUrl = new URL(consentLocation, BASE_URL).toString();

  const routes = [
    `${BASE_URL}/`,
    `${BASE_URL}/profile`,
    `${BASE_URL}/security`,
    `${BASE_URL}/sessions`,
    `${BASE_URL}/applications`,
    `${BASE_URL}/activity`,
    `${BASE_URL}/admin`,
    `${BASE_URL}/admin/users`,
    `${BASE_URL}/admin/users/${secondUserId}`,
    `${BASE_URL}/admin/clients`,
    `${BASE_URL}/admin/resources`,
    `${BASE_URL}/admin/invitations`,
    `${BASE_URL}/admin/audit`,
    `${BASE_URL}/admin/settings`,
    consentUrl,
  ];

  const args = [
    "boneyard-js",
    "build",
    ...routes,
    "--out",
    "./src/client/bones",
    "--breakpoints",
    "375,768,1280",
    "--wait",
    "1200",
    "--no-scan",
    "--force",
    ...cookiePairs.flatMap((pair) => ["--cookie", pair]),
  ];

  const result = await runCommand("bunx", args);
  assert.equal(result.code, 0, "boneyard-js build failed");

  for (const name of EXPECTED_BONES) {
    const filePath = resolve(BONES_DIR, `${name}.bones.json`);
    assert.ok(existsSync(filePath), `Missing bone file: ${filePath}`);
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as {
      breakpoints?: Record<string, { bones?: unknown[] }>;
    };
    for (const bp of ["375", "768", "1280"]) {
      const bones = parsed.breakpoints?.[bp]?.bones ?? [];
      assert.ok(bones.length > 0, `Expected non-empty bones for ${name} at breakpoint ${bp}`);
    }
  }
  console.log(`Verified ${EXPECTED_BONES.length} Boneyard skeleton files across 375/768/1280.`);
} finally {
  if (consentId) {
    await platform.env.DB.prepare("DELETE FROM oauth_consent WHERE id = ?").bind(consentId).run();
  }
  if (resourceId) {
    await platform.env.DB.prepare("DELETE FROM oauth_resource WHERE id = ?").bind(resourceId).run();
  }
  if (clientId) {
    await platform.env.DB.prepare("DELETE FROM oauth_client WHERE client_id = ?")
      .bind(clientId)
      .run();
  }
  if (invitationId) {
    await platform.env.DB.prepare("DELETE FROM invitation WHERE id = ?").bind(invitationId).run();
  }
  if (passkeyId) {
    await platform.env.DB.prepare("DELETE FROM passkey WHERE id = ?").bind(passkeyId).run();
  }
  for (const uid of [secondUserId, ownerId].filter(Boolean)) {
    await platform.env.DB.prepare("DELETE FROM security_event WHERE user_id = ?").bind(uid).run();
    await platform.env.DB.prepare("DELETE FROM user WHERE id = ?").bind(uid).run();
  }
  await platform.env.DB.prepare("DELETE FROM audit_log WHERE actor_email = ?")
    .bind("e2e-owner@example.com")
    .run();
  await platform.dispose();
  wranglerProc.kill("SIGTERM");
}
