import type { EmailAddress, Env } from "../env";

export const DEFAULT_EMAIL_FROM_ADDRESS = "auth@mail.amansanoj.com";
export const DEFAULT_EMAIL_FROM_NAME = "Auth";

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
  from: EmailAddress;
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

export function resolveSenderConfig(
  env: Pick<Env, "EMAIL_FROM_ADDRESS" | "EMAIL_FROM_NAME">,
): EmailAddress {
  const email = env.EMAIL_FROM_ADDRESS?.trim() || DEFAULT_EMAIL_FROM_ADDRESS;
  const name = env.EMAIL_FROM_NAME?.trim() || DEFAULT_EMAIL_FROM_NAME;
  return { email, name };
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
  const subject = escapeHtml(payload.subject);
  const heading = escapeHtml(payload.heading);
  const body = escapeHtml(payload.body).replaceAll("\n", "<br />");
  const footnote = escapeHtml(
    payload.footnote ?? "If you did not request this email, you can safely ignore it.",
  );
  const preheader = escapeHtml(payload.body.slice(0, 120));

  const actionBlock =
    payload.actionLabel && payload.actionUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 20px;">
          <tr>
            <td style="border-radius:6px;background-color:#263450;">
              <a href="${escapeHtml(payload.actionUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 20px;font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;line-height:1.2;color:#fafafa;text-decoration:none;border-radius:6px;">
                ${escapeHtml(payload.actionLabel)}
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 16px;font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#52525b;">
          If the button does not work, copy and open this link:<br />
          <a href="${escapeHtml(payload.actionUrl)}" style="font-family:'Geist Mono',ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;color:#263450;word-break:break-all;text-decoration:underline;">${escapeHtml(payload.actionUrl)}</a>
        </p>`
      : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#fafafa;color:#1a1a1a;font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#ffffff;border:1px solid #d4d4d4;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="height:4px;background-color:#263450;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:20px 28px;border-bottom:1px solid #e5e5e5;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="font-family:'Instrument Sans','Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;color:#263450;letter-spacing:-0.02em;">
                      Auth
                    </td>
                    <td align="right" style="width:16px;">
                      <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background-color:#f0a133;"></span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-family:'Instrument Sans','Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;font-weight:600;line-height:1.25;color:#1a1a1a;letter-spacing:-0.02em;">${heading}</h1>
                <p style="margin:0 0 16px;font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#3f3f46;">${body}</p>
                ${actionBlock}
                <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e5e5e5;font-family:'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#52525b;">${footnote}</p>
              </td>
            </tr>
          </table>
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
    payload.footnote ?? "If you did not request this email, you can safely ignore it.",
  );
  return parts.join("\n");
}

export function renderTransactionalEmail(payload: EmailPayload): { html: string; text: string } {
  return {
    html: renderEmailHtml(payload),
    text: renderEmailText(payload),
  };
}

export async function sendTransactionalEmail(env: Env, payload: EmailPayload): Promise<void> {
  const from = resolveSenderConfig(env);
  const { html, text } = renderTransactionalEmail(payload);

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

  throw new Error("Cloudflare EMAIL binding is not configured for transactional email delivery.");
}
