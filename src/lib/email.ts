import type { EmailAddress, Env } from "../env";

export const DEFAULT_EMAIL_FROM_ADDRESS = "auth@mail.amansanoj.com";
export const DEFAULT_EMAIL_FROM_NAME = "Auth";
const ORIGIN = "https://auth.amansanoj.com";
const LINK_HOURS = 1;
export const EMAIL_LINK_TTL_SECONDS = LINK_HOURS * 3600;

export interface EmailPayload {
  to: string;
  subject: string;
  heading: string;
  body: string;
  actionLabel?: string;
  actionUrl?: string;
  footnote?: string;
  preheader?: string;
}

// Better Auth uses the same verification callback for signup, resend and the new inbox.
export const emailMessage = {
  verify: (to: string, actionUrl: string): Required<EmailPayload> => ({
    to,
    actionUrl,
    subject: "Verify your email address for Auth",
    heading: "Verify your email address",
    preheader: "Confirm that this address belongs to you.",
    body: "Someone requested to use this email address for an Auth account. Verify it to finish setting up your account or complete an email change.",
    actionLabel: "Verify email address",
    footnote: "If you didn’t request this, ignore this email. Don’t share this link.",
  }),
  reset: (to: string, actionUrl: string): Required<EmailPayload> => ({
    to,
    actionUrl,
    subject: "Reset your Auth password",
    heading: "Reset your password",
    preheader: "Choose a new password for your Auth account.",
    body: "We received a request to reset your Auth password. Choosing a new password signs you out on all devices.",
    actionLabel: "Reset password",
    footnote: "If you didn’t request this, ignore this email. Your password won’t change.",
  }),
  change: (to: string, actionUrl: string, newEmail: string): Required<EmailPayload> => ({
    to,
    actionUrl,
    subject: "Confirm your Auth email change",
    heading: "Confirm your email change",
    preheader: "Review the request to change your sign-in address.",
    body: `You asked to change your Auth email address to ${newEmail}. Confirm this request and we’ll send a verification link to the new address.`,
    actionLabel: "Confirm email change",
    footnote:
      "If you didn’t request this, don’t confirm it. Sign in to Auth directly and review your active sessions.",
  }),
};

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

function useTestSink(env: Env): boolean {
  if (env.ENVIRONMENT !== "test") return false;
  const url = URL.parse(env.AUTH_BASE_URL ?? "");
  return !!url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

export function canDeliverEmail(env: Env): boolean {
  if (env.ENVIRONMENT === "test") return useTestSink(env);
  if (!env.EMAIL?.send) return false;
  if (env.ENVIRONMENT === "development") return true;
  return (
    env.EMAIL_FROM_ADDRESS === DEFAULT_EMAIL_FROM_ADDRESS &&
    env.EMAIL_FROM_NAME === DEFAULT_EMAIL_FROM_NAME &&
    (env.AUTH_BASE_URL ?? ORIGIN) === ORIGIN
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function validateAction(value: string, origin: string) {
  const url = URL.parse(value);
  const trusted = (u: URL | null) => u && u.origin === origin && !u.username && !u.password;
  if (!url || !trusted(url) || !["https:", "http:"].includes(url.protocol)) {
    throw new Error("Invalid email action.");
  }
  for (const callback of url.searchParams.getAll("callbackURL")) {
    if (!trusted(URL.parse(callback, origin))) throw new Error("Invalid email callback.");
  }
}

const bodyFont =
  "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const headingFont = `'Instrument Sans',${bodyFont}`;
const table = 'role="presentation" border="0" cellspacing="0" cellpadding="0"';

export function renderTransactionalEmail(payload: EmailPayload, origin = ORIGIN) {
  if (payload.actionUrl) validateAction(payload.actionUrl, origin);
  const link = escapeHtml(payload.actionUrl ?? "");
  const label = escapeHtml(payload.actionLabel ?? "");
  const action = link && label;
  const fallback = "If the button doesn’t work, copy this link into your browser.";
  const expiry = `This link expires in ${LINK_HOURS} hour.`;
  const note = payload.footnote ?? "If you didn’t request this, ignore this email.";
  const text = [
    "Auth",
    payload.heading,
    payload.body,
    ...(action ? [`${payload.actionLabel}: ${payload.actionUrl}`, expiry] : []),
    note,
  ].join("\n\n");

  // Inline Brand HEX fallbacks for clients that discard the style block.
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(payload.subject)}</title>
<style>
:root {color-scheme: light dark; supported-color-schemes: light dark}
@media (prefers-color-scheme: dark) {
  .page {background-color:#050505!important}
  .ink {color:#e6e6e6!important}
  .quiet {color:#ccc!important;border-color:#333!important}
  .link {color:#afbdd9!important}
  .action {background-color:#afbdd9!important;color:#050505!important}
  .light-logo {display:none!important}
  .dark-logo {display:block!important;max-height:none!important}
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background-color:#fafafa">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(payload.preheader ?? payload.heading)}</div>
<table ${table} width="100%" class="page" style="background-color:#fafafa;table-layout:fixed">
<tr><td align="center" style="padding:36px 20px">
<!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
<table ${table} width="100%" style="max-width:560px;table-layout:fixed">
<tr><td style="padding-bottom:32px">
<table ${table}><tr>
<td width="36" style="padding-right:12px">
<img class="light-logo" alt="" width="36" src="${ORIGIN}/as-email.png" style="display:block;border:0;height:auto">
<!--[if !mso]><!--><img class="dark-logo" alt="" width="36" src="${ORIGIN}/as-email-dark.png" style="display:none;max-height:0;border:0;height:auto"><!--<![endif]-->
</td><td class="ink" style="font:600 20px/1.3 ${headingFont};color:#1a1a1a">Auth</td>
</tr></table></td></tr>
<tr><td class="ink" style="font-family:${bodyFont};color:#1a1a1a;overflow-wrap:anywhere;word-wrap:break-word">
<h1 style="font:600 26px/1.25 ${headingFont};margin:0 0 16px;letter-spacing:-0.02em">${escapeHtml(payload.heading)}</h1>
<p style="font-size:16px;line-height:1.55;margin:0 0 24px">${escapeHtml(payload.body).replaceAll("\n", "<br>")}</p>
${
  action
    ? `<table ${table}><tr><td class="action" align="center" style="background-color:#263450;border-radius:6px;mso-padding-alt:12px 20px">
<a class="action" href="${link}" rel="noreferrer" style="display:inline-block;background-color:#263450;color:#fafafa;padding:12px 20px;border-radius:6px;text-decoration:none;font:600 16px/1.4 ${bodyFont}">${label}</a>
</td></tr></table>
<p class="quiet" style="font-size:14px;line-height:1.5;margin:12px 0 0;color:#4d4d4d">${expiry}</p>`
    : ""
}
<p style="font-size:15px;line-height:1.55;margin:24px 0 0">${escapeHtml(note)}</p>
${
  action
    ? `<p class="quiet" style="border-top:1px solid #ccc;padding-top:20px;margin:28px 0 0;color:#4d4d4d;font-size:14px;line-height:1.55">${fallback}<br>
<a class="link" href="${link}" rel="noreferrer" style="color:#263450;text-decoration:underline;word-break:break-all;word-wrap:break-word">${link}</a></p>`
    : ""
}
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
  return { html, text };
}

export async function sendTransactionalEmail(env: Env, payload: EmailPayload): Promise<void> {
  if (!canDeliverEmail(env)) {
    throw new Error("Cloudflare EMAIL binding is not configured for transactional email delivery.");
  }
  const from = resolveSenderConfig(env);
  if ([payload.to, payload.subject, from.email, from.name].some((value) => /[\r\n]/.test(value))) {
    throw new Error("Invalid email header.");
  }
  const { html, text } = renderTransactionalEmail(
    payload,
    new URL(env.AUTH_BASE_URL ?? ORIGIN).origin,
  );
  const message = { to: payload.to, from, subject: payload.subject, html, text };
  if (useTestSink(env)) {
    testEmailSink.push(message);
    return;
  }
  if (!env.EMAIL) throw new Error("Email delivery unavailable.");
  try {
    await env.EMAIL.send(message);
  } catch {
    // Better Auth logs callback failures. Provider errors may include message content.
    throw new Error("Transactional email delivery failed.");
  }
}
