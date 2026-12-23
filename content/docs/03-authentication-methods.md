---
title: Authentication methods
description: Passkeys, email and password, TOTP MFA, and recovery codes.
---

Auth supports phishing-resistant passkeys and credential-based authentication with TOTP MFA.

## Passkeys and security keys

Open [Security](/security), name the device and choose **Add passkey**. Complete the prompt on your device. Keep another way to sign in before removing an old passkey.

- Scoped strictly to `rpID: "auth.amansanoj.com"` in production.
- Supports conditional mediation (browser autofill), multiple passkeys per account, labeling, and removal with last-method protection.

## Email and password

- Passphrases between 12 and 128 characters (no arbitrary character-class rules).
- Privacy-preserving HaveIBeenPwned k-anonymity check (5-char SHA-1 prefix; ignores `:0` padded entries).
- Email verification required before sign-in in production.

## Two-factor authentication and recovery codes

Scan the QR code in your authenticator app or enter the setup key manually. Confirm with a current code and save your recovery codes offline. Treat each code like a password.

Each recovery code works once. A password reset revokes active sessions and leaves two-factor authentication enabled.
