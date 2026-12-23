import type { Env } from "../env";

export interface EmailPayload {
  to: string;
  subject: string;
  heading: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  footnote?: string;
}

export interface CapturedEmail {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}

const testEmailSink: CapturedEmail[] = [];

export function getCapturedTestEmails(): CapturedEmail[] {
  return testEmailSink;
}

export function clearCapturedTestEmails(): void {
  testEmailSink.length = 0;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderEmailHtml(payload: EmailPayload): string {
  const heading = escapeHtml(payload.heading);
  const body = escapeHtml(payload.body).replaceAll("\n", "<br />");
  const footnote = escapeHtml(
    payload.footnote ?? "If you did not initiate this request, you can safely ignore this message.",
  );
  const actionBlock =
    payload.actionLabel && payload.actionUrl
      ? `<p style="margin:24px 0;">
          <a href="${escapeHtml(payload.actionUrl)}" style="display:inline-block;background:#263450;color:#fafafa;text-decoration:none;font-weight:500;font-size:14px;padding:10px 18px;border-radius:6px;">
            ${escapeHtml(payload.actionLabel)}
          </a>
        </p>
        <p style="margin:0 0 16px;font-size:12px;color:#666666;word-break:break-all;">
          Or open: <a href="${escapeHtml(payload.actionUrl)}" style="color:#263450;">${escapeHtml(payload.actionUrl)}</a>
        </p>`
      : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(payload.subject)}</title>
  </head>
  <body style="margin:0;padding:32px 16px;background:#fafafa;color:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.55;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d4d4d4;border-radius:8px;">
      <tr>
        <td style="padding:24px 28px;border-bottom:1px solid #e5e5e5;">
          <span style="display:inline-block;font-size:15px;font-weight:600;color:#263450;letter-spacing:-0.01em;">Auth</span>
          <span style="display:inline-block;width:6px;height:6px;border-radius:999px;background:#f0a133;margin-left:6px;vertical-align:middle;"></span>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#1a1a1a;letter-spacing:-0.02em;">${heading}</h1>
          <p style="margin:0 0 16px;font-size:14px;color:#3f3f46;">${body}</p>
          ${actionBlock}
          <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e5e5e5;font-size:12px;color:#666666;">${footnote}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderEmailText(payload: EmailPayload): string {
  const parts = [`Auth — ${payload.heading}`, "", payload.body];
  if (payload.actionLabel && payload.actionUrl) {
    parts.push("", `${payload.actionLabel}: ${payload.actionUrl}`);
  }
  parts.push(
    "",
    payload.footnote ?? "If you did not initiate this request, you can safely ignore this message.",
  );
  return parts.join("\n");
}

export async function sendTransactionalEmail(env: Env, payload: EmailPayload): Promise<void> {
  const from = env.EMAIL_FROM ?? "Auth <auth@amansanoj.com>";
  const html = renderEmailHtml(payload);
  const text = renderEmailText(payload);

  const isProductionOrigin = (env.AUTH_BASE_URL ?? "").startsWith("https://auth.amansanoj.com");
  if (env.ENVIRONMENT === "test" && !isProductionOrigin) {
    testEmailSink.push({ to: payload.to, from, subject: payload.subject, html, text });
    return;
  }

  if (env.EMAIL) {
    await env.EMAIL.send({
      to: payload.to,
      from,
      subject: payload.subject,
      html,
      text,
    });
    return;
  }

  if (env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Email delivery failed (${res.status}): ${detail}`);
    }
    return;
  }

  throw new Error(
    "No transactional email transport configured. Configure Cloudflare EMAIL binding or RESEND_API_KEY.",
  );
}
