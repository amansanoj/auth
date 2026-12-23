---
title: Overview
description: One account for Aman Sanoj applications.
---

Auth (`https://auth.amansanoj.com`) is the centralized, independent identity and authorization platform for the Aman Sanoj product ecosystem.

## Find your starting point

- [Sign in](/sign-in) to manage your profile, passkeys and sessions.
- [Secure your account](/docs/authentication-methods) with a passkey or authenticator.
- [Run Auth locally](/docs/getting-started) to develop and test changes.
- [Integrate an application](/docs/application-integration) using OAuth and OpenID Connect.

## How sign-in works

Auth verifies your credentials directly. Applications redirect you here to sign in and approve access. You never need to enter your Auth password in a relying application.

- **Strict isolation:** Host-only session cookies on `auth.amansanoj.com` are never shared across `*.amansanoj.com` subdomains.
- **Protocols:** OAuth 2.1 (Authorization Code + mandatory PKCE `S256`), OpenID Connect Core 1.0, RFC 8707 resource indicators, RFC 9068 JWT access tokens, and WebAuthn passkeys.
