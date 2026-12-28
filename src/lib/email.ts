import brandTokens from "@amansanoj/brand/tokens";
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
  category?: string;
  fallbackLabel?: string;
}

// Better Auth shares one verification callback. Choose copy only from the
// originating route, never from a user-supplied callback or token contents.
const verification = {
  signup: {
    category: "Account setup",
    subject: "Verify your email address for Auth",
    preheader: "Confirm your address to finish creating your account.",
    heading: "Verify your email address",
    body: "You used this address to create an Auth account. Verify it to finish setting up your account and sign in.",
    footnote: "If you didn’t create this account, ignore this email. Don’t forward the link.",
  },
  resend: {
    category: "Account setup",
    subject: "Your new Auth verification link",
    preheader: "Use this link to finish verifying your email address.",
    heading: "Your new verification link",
    body: "You asked for another verification email. Use this link to confirm your address, then sign in to Auth.",
    footnote:
      "If you didn’t ask for a new link, ignore this email. Don’t share the link with anyone.",
  },
  newAddress: {
    category: "Email change",
    subject: "Verify your new email address for Auth",
    preheader: "Finish changing the email address you use to sign in.",
    heading: "Verify your new address",
    body: "Someone chose this address as their new sign-in email for Auth. If that was you, verify it to complete the change.",
    footnote:
      "If you didn’t request this change, ignore this email. Don’t share the link with anyone.",
  },
  unknown: {
    category: "Email verification",
    subject: "Verify your email address for Auth",
    preheader: "Confirm that this email address belongs to you.",
    heading: "Verify your email address",
    body: "We received a request to use this address for an Auth account. Verify it only if you made the request.",
    footnote: "If you didn’t request this, ignore this email. Don’t share the link with anyone.",
  },
};

function verificationCopy(request?: Request) {
  if (!request) return verification.unknown;
  const path = new URL(request.url).pathname;
  if (request.method === "POST") {
    if (path === "/api/auth/sign-up/email") return verification.signup;
    if (path === "/api/auth/send-verification-email") return verification.resend;
    if (path === "/api/auth/change-email") return verification.newAddress;
  }
  if (request.method === "GET" && path === "/api/auth/verify-email") return verification.newAddress;
  return verification.unknown;
}

export const emailMessage = {
  verify: (to: string, actionUrl: string, request?: Request): Required<EmailPayload> => ({
    ...verificationCopy(request),
    to,
    actionUrl,
    actionLabel: "Verify email address",
    fallbackLabel: "Open verification link",
  }),
  reset: (to: string, actionUrl: string): Required<EmailPayload> => ({
    to,
    actionUrl,
    category: "Account recovery",
    subject: "Reset your Auth password",
    heading: "Reset your password",
    preheader: "Choose a new password to regain access to your account.",
    body: "We received a request to reset your Auth password. When you save a new password, you’ll be signed out on all devices.",
    actionLabel: "Reset password",
    fallbackLabel: "Open password reset link",
    footnote: "If you didn’t request a reset, ignore this email. Your password won’t change.",
  }),
  change: (to: string, actionUrl: string, newEmail: string): Required<EmailPayload> => ({
    to,
    actionUrl,
    category: "Email change",
    subject: "Confirm your Auth email change",
    heading: "Confirm your email change",
    preheader: "Review the new sign-in address before you confirm.",
    body: `You asked to change your sign-in address. If you confirm, we’ll send a verification link to ${newEmail}`,
    actionLabel: "Confirm email change",
    fallbackLabel: "Open confirmation link",
    footnote:
      "If you didn’t request this change, don’t confirm it. Sign in to Auth directly and review your active sessions.",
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
  const fallback = escapeHtml(payload.fallbackLabel ?? "Open link directly");
  const expiry = `This link expires in ${LINK_HOURS} hour.`;
  const note = payload.footnote ?? "If you didn’t request this, ignore this email.";
  const text = [
    "Auth",
    payload.heading,
    payload.body,
    ...(action ? [`${payload.actionLabel}: ${payload.actionUrl}`, expiry] : []),
    note,
  ].join("\n\n");

  const { light, dark } = brandTokens.color.hex;
  // One column, inline Brand colors and a table button for clients that strip CSS.
  // Both anchors carry the original URL. Only the plain-text part prints the token.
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
@media (max-width:520px) {
  .canvas {padding:16px 10px!important}
  .inset {padding:24px 20px!important}
  .heading {font-size:24px!important}
  .button {width:100%!important}
  .category {letter-spacing:.06em!important}
}
@media (prefers-color-scheme:dark) {
  .page {background-color:${dark.base.background}!important}
  .paper {background-color:${dark.background["950"]}!important;border-color:${dark.background["800"]}!important}
  .rule {border-color:${dark.background["800"]}!important}
  .ink {color:${dark.base.text}!important}
  .quiet {color:${dark.text["200"]}!important}
  .category {color:${dark.base.secondary}!important;background-color:${dark.secondary["950"]}!important}
  .link {color:${dark.base.primary}!important}
  .action {background-color:${dark.base.primary}!important;color:${dark.base.background}!important}
  .light-logo {display:none!important}
  .dark-logo {display:block!important;max-height:none!important}
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background-color:${light.background["50"]}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(payload.preheader ?? payload.heading)}</div>
<table ${table} class="page" width="100%" style="background-color:${light.background["50"]};table-layout:fixed">
<tr><td class="canvas" align="center" style="padding:48px 12px">
<!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
<table ${table} class="paper" width="100%" style="table-layout:fixed;max-width:560px;background-color:${light.base.background};border:1px solid ${light.background["100"]};border-radius:12px">
<tr><td class="inset" style="padding:32px 7%">
<table ${table} width="100%">
<tr><td valign="middle">
<table ${table}><tr>
<td style="padding-right:10px">
<img class="light-logo" alt="" width="32" src="${ORIGIN}/as-email.png" style="display:block;border:0;height:auto">
<!--[if !mso]><!--><img class="dark-logo" alt="" width="32" src="${ORIGIN}/as-email-dark.png" style="display:none;max-height:0;border:0;height:auto"><!--<![endif]-->
</td><td class="ink" style="font-family:${headingFont};font-weight:600;font-size:18px;line-height:1.3;color:${light.base.text}">Auth</td>
</tr></table>
</td>
<td align="right" valign="middle" style="padding-left:12px">
<table ${table}><tr><td class="category" align="center" style="background-color:${light.secondary["50"]};color:${light.secondary["800"]};padding:4px 10px;border-radius:6px;font-family:${bodyFont};font-size:12px;line-height:1.5;font-weight:500;letter-spacing:.08em;text-transform:uppercase">${escapeHtml(payload.category ?? "Account access")}</td></tr></table>
</td></tr></table>
</td></tr>
<tr><td class="ink inset rule" style="padding:32px 7%;font-family:${bodyFont};color:${light.base.text};overflow-wrap:anywhere;word-wrap:break-word;border-top:1px solid ${light.background["100"]}">
<h1 class="heading" style="font-family:${headingFont};font-size:28px;font-weight:600;line-height:1.2;margin:0 0 16px;letter-spacing:-.03em">${escapeHtml(payload.heading)}</h1>
<p style="font-size:16px;line-height:1.55;margin:0">${escapeHtml(payload.body).replaceAll("\n", "<br>")}</p>
${
  action
    ? `<table ${table} class="button" style="margin-top:24px"><tr><td class="action" align="center" style="background-color:${light.base.primary};border-radius:6px;mso-padding-alt:12px 20px">
<a class="action" href="${link}" rel="noreferrer" style="display:block;background-color:${light.base.primary};color:${light.base.background};padding:12px 20px;border-radius:6px;text-decoration:none;font-family:${bodyFont};font-size:16px;font-weight:600;line-height:1.4">${label}</a>
</td></tr></table>
<p class="quiet" style="font-size:14px;line-height:1.5;margin:12px 0 0;color:${light.text["700"]}">${expiry}</p>`
    : ""
}
</td></tr>
<tr><td class="quiet inset rule" style="padding:24px 7% 32px;border-top:1px solid ${light.background["100"]};font-family:${bodyFont};font-size:14px;line-height:1.55;color:${light.text["700"]}">
<p style="margin:0">${escapeHtml(note)}</p>
${action ? `<p style="margin:16px 0 0">Button not working?<br><a class="link" href="${link}" rel="noreferrer" style="color:${light.base.primary};text-decoration:underline;font-weight:500">${fallback}</a></p>` : ""}
</td></tr>
</table>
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
