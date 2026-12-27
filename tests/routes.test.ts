import { describe, expect, it } from "bun:test";
import type { Env } from "../src/env";
import docs from "../src/generated/docs-slugs.json";
import { oauthList } from "../src/lib/oauth-list";
import { createApp } from "../src/worker";

const shell = "<main>Auth</main>";
const env = {
  ASSETS: {
    fetch: (url: URL) =>
      url.pathname === "/"
        ? new Response(shell, { headers: { "Content-Type": "text/html" } })
        : new Response("missing", { status: 404 }),
  },
} as unknown as Env;
const app = createApp();
const request = (path: string) =>
  app.request(`https://auth.example${path}`, { headers: { accept: "text/html" } }, env);

describe("Navigation and response boundaries", () => {
  it("serves documentation deep links", async () => {
    for (const slug of docs) {
      const res = await request(`/docs/${slug}`);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(shell);
    }
  });
  it("keeps account and authentication routes private", async () => {
    for (const path of [
      "/",
      "/profile",
      "/security",
      "/admin",
      "/reset-password",
      "/consent",
      "/two-factor",
      "/sessions",
      "/applications",
      "/activity",
      "/verify-email",
      "/register",
      "/sign-in",
      "/forgot-password",
    ]) {
      const res = await request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
  });
  it("returns a branded 404 for navigation and JSON for unknown API routes", async () => {
    for (const path of ["/docs/missing", "/missing"]) {
      const res = await request(path);
      expect(res.status).toBe(404);
      expect(await res.text()).toBe(shell);
    }
    for (const path of ["/api/missing", "/oauth2/missing", "/.well-known/missing", "/missing.js"]) {
      const res = await request(path);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
    }
  });
  it("reads both provider and Drizzle list representations", () => {
    const scopes = ["inventory:read", "stock:read"];
    expect(oauthList(scopes)).toEqual(scopes);
    expect(oauthList(JSON.stringify(scopes))).toEqual(scopes);
    expect(oauthList(null)).toEqual([]);
    expect(oauthList({})).toEqual([]);
  });
});
