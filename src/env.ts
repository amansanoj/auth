export type RegistrationPolicy = "owner_only" | "allowlist" | "invite_only" | "public";

export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface SendEmailMessage {
  to: string | string[];
  from: string;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
}

export interface SendEmailBinding {
  send(message: SendEmailMessage): Promise<void>;
}

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  AUTH_RATE_LIMIT?: RateLimitBinding;
  TOKEN_RATE_LIMIT?: RateLimitBinding;
  EMAIL?: SendEmailBinding;

  ENVIRONMENT?: string;
  AUTH_BASE_URL?: string;
  BETTER_AUTH_SECRET?: string;
  REGISTRATION_POLICY?: string;
  OWNER_BOOTSTRAP_EMAIL?: string;
  APPROVED_EMAILS?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}
