export type RegistrationPolicy = "owner_only" | "allowlist" | "invite_only" | "public" | "closed";

export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface EmailAddress {
  name: string;
  email: string;
}

export interface SendEmailMessage {
  to: string | EmailAddress | (string | EmailAddress)[];
  from: string | EmailAddress;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string | EmailAddress;
}

export interface SendEmailBinding {
  send(message: SendEmailMessage): Promise<{ messageId?: string } | undefined>;
}

export interface Env {
  DB: D1Database;
  AVATARS?: R2Bucket;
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
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_FROM_NAME?: string;
}
