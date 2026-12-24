---
title: Authentication methods
description: Passkeys, email and password, TOTP MFA, and recovery codes.
---

Use a passkey or sign in with your email address and password. Open [Profile](/profile) to update your name or email. Manage sign-in methods in [Security](/security).

## Passkeys and security keys

Name the device and choose **Add passkey**. Complete the prompt on your device. Keep another way to sign in before removing an old passkey.

Production passkeys are registered for `auth.amansanoj.com`. You can register multiple passkeys, rename them and remove unused keys.

## Email and password

- Passphrases between 12 and 128 characters (no arbitrary character-class rules).
- Auth checks new passwords against known breaches using a short hash prefix.
- Email verification required before sign-in in production.

## Two-factor authentication and recovery codes

Scan the QR code in your authenticator app or enter the setup key manually. Confirm with a current code and save your recovery codes offline. Treat each code like a password.

Each recovery code works once. A password reset revokes active sessions and leaves two-factor authentication enabled.
