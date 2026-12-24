import { describe, expect, it } from "bun:test";
import type { Env } from "../src/env";
import {
  EMAIL_LINK_TTL_SECONDS,
  clearCapturedTestEmails,
  emailMessage,
  getCapturedTestEmails,
  renderTransactionalEmail,
  sendTransactionalEmail,
} from "../src/lib/email";
import { createApp } from "../src/worker";

const origin = "https://auth.amansanoj.com";
const recipient = "reader@example.test";
const verify = `${origin}/api/auth/verify-email?token=sample&callbackURL=%2Fverify-email`;
const base = {
  ENVIRONMENT: "production",
  AUTH_BASE_URL: origin,
  EMAIL_FROM_ADDRESS: "auth@mail.amansanoj.com",
  EMAIL_FROM_NAME: "Auth",
  DB: {} as D1Database,
};

describe("Transactional delivery", () => {
  it("renders complete alternatives for every message without echoing the recipient", () => {
    expect(EMAIL_LINK_TTL_SECONDS).toBe(3600);
    for (const message of [
      emailMessage.verify(recipient, verify),
      emailMessage.reset(
        recipient,
        `${origin}/api/auth/reset-password/sample?callbackURL=%2Freset-password`,
      ),
      emailMessage.change(recipient, verify, "change@example.test"),
    ]) {
      const { html, text } = renderTransactionalEmail(message);
      expect(html).toContain(message.preheader);
      expect(html).toContain(message.actionLabel);
      expect(html.match(/href="/g)).toHaveLength(2);
      expect(text).toContain(message.actionUrl);
      expect(text).toContain(message.actionLabel);
      for (const content of [html, text]) {
        expect(content).toContain(message.heading);
        expect(content).toContain("expires in 1 hour");
        expect(content).toContain(message.footnote);
        expect(content).not.toContain(recipient);
      }
    }
  });

  it("distinguishes signup, resend and new-address verification without reading a token", () => {
    const request = (path: string, method = "POST") =>
      new Request(`${origin}/api/auth/${path}`, { method });
    const signup = emailMessage.verify(recipient, verify, request("sign-up/email"));
    const resend = emailMessage.verify(recipient, verify, request("send-verification-email"));
    const newAddress = emailMessage.verify(recipient, verify, request("verify-email", "GET"));
    expect(new Set([signup.subject, resend.subject, newAddress.subject]).size).toBe(3);
    expect(signup.body).toContain("create an Auth account");
    expect(resend.body).toContain("another verification email");
    expect(newAddress.body).toContain("complete the change");
    expect(emailMessage.verify(recipient, verify, request("change-email"))).toEqual(newAddress);
    for (const source of [
      request("verify-email"),
      request("unknown?callbackURL=/api/auth/sign-up/email"),
    ]) {
      expect(emailMessage.verify(recipient, verify, source)).toEqual(
        emailMessage.verify(recipient, verify),
      );
    }
  });

  it("preserves both destinations and keeps action parameters out of the visible HTML", () => {
    const target = `${verify}&example=${"preview".repeat(128)}%2B%26%3D`;
    const message = emailMessage.verify(recipient, target);
    const { html, text } = renderTransactionalEmail(message);
    const urls = Array.from(html.matchAll(/href="([^"]+)"/g), (match) =>
      match[1].replaceAll("&amp;", "&"),
    );
    expect(urls).toEqual([target, target]);
    expect(text).toContain(target);
    expect(html.replaceAll(/href="[^"]+"/g, "")).not.toContain("token=");
    expect(html).toContain(message.fallbackLabel);
    expect(html).toContain(message.category);
  });

  it("escapes interpolated HTML and keeps a copyable plain URL", () => {
    const address = `${"A".repeat(140)}<tag attr="'&">@example.test`;
    const { html, text } = renderTransactionalEmail(
      emailMessage.change(recipient, verify, address),
    );
    expect(html).toContain("&lt;tag attr=&quot;&#39;&amp;&quot;&gt;");
    expect(html).toContain("&amp;callbackURL");
    expect(html).not.toContain("<tag");
    expect(text).toContain(address);
    expect(text).toContain(verify);
  });

  it("refuses foreign origins, credentials and unsafe callback targets", () => {
    for (const url of [
      "javascript:void(0)",
      "https://auth.amansanoj.com.example.test/",
      "https://user@auth.amansanoj.com/",
      `${verify}&callbackURL=%2F%2Fexample.test`,
      `${verify}&callbackURL=https%3A%2F%2Fexample.test`,
    ]) {
      expect(() => renderTransactionalEmail(emailMessage.verify(recipient, url))).toThrow();
    }
  });

  it("uses the test sink only on loopback and never sends to a real binding in test mode", async () => {
    clearCapturedTestEmails();
    let calls = 0;
    const env: Env = {
      ...base,
      ENVIRONMENT: "test",
      EMAIL: {
        send: async () => {
          calls++;
          return undefined;
        },
      },
    };
    await expect(
      sendTransactionalEmail(env, emailMessage.verify(recipient, verify)),
    ).rejects.toThrow();
    const local = "http://localhost:8787";
    await sendTransactionalEmail(
      { ...env, AUTH_BASE_URL: local },
      emailMessage.verify(recipient, verify.replace(origin, local)),
    );
    expect(calls).toBe(0);
    expect(getCapturedTestEmails()).toHaveLength(1);
    clearCapturedTestEmails();
  });

  it("fails closed before account lookup if delivery is unavailable", async () => {
    const app = createApp();
    for (const route of [
      "send-verification-email",
      "request-password-reset",
      "sign-up/email",
      "change-email",
    ]) {
      const res = await app.request(`${origin}/api/auth/${route}`, { method: "POST" }, base);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({
        message: "Email delivery is unavailable. Try again later.",
      });
    }
  });

  it("rejects sender and header changes and strips transport details", async () => {
    let calls = 0;
    const env = {
      ...base,
      EMAIL: {
        send: async () => {
          calls++;
          throw new Error(verify);
        },
      },
    };
    const msg = emailMessage.verify(recipient, verify);
    await expect(
      sendTransactionalEmail({ ...env, EMAIL_FROM_NAME: "Other" }, msg),
    ).rejects.toThrow();
    await expect(
      sendTransactionalEmail(env, { ...msg, subject: "Test\r\nCc: x@example.test" }),
    ).rejects.toThrow("Invalid email header.");
    expect(calls).toBe(0);
    await expect(sendTransactionalEmail(env, msg)).rejects.toThrow(
      /^Transactional email delivery failed\.$/,
    );
    expect(calls).toBe(1);
  });
});
