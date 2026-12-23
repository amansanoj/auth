---
title: Authentication methods
description: Passkeys, email and password, TOTP MFA, and recovery codes.
---

Auth supports phishing-resistant passkeys and credential-based authentication with TOTP MFA.

## Passkeys & Security Keys

- Powered by `@better-auth/passkey` (WebAuthn / FIDO2).
- Scoped strictly to `rpID: "auth.amansanoj.com"` in production.
- Supports conditional mediation (browser autofill), multiple passkeys per account, labeling, and removal with last-method protection.

## Email & Password

- Passphrases between 12 and 128 characters (no arbitrary character-class rules).
- Privacy-preserving HaveIBeenPwned k-anonymity check (5-char SHA-1 prefix; ignores `:0` padded entries).
- Email verification required before sign-in in production.

## TOTP MFA & Recovery Codes

- Standard `otpauth://` TOTP enrollment with QR code and manual secret.
- Single-use recovery codes; password reset revokes active sessions without disabling MFA.
