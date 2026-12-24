---
title: Overview
description: One account for Aman Sanoj applications.
---

Use Auth to sign in, manage your account and choose which applications can access your information.

## Get started

- [Sign in](/sign-in) to manage your profile, passkeys and sessions.
- [Secure your account](/docs/authentication-methods) with a passkey or authenticator.
- [Run Auth locally](/docs/getting-started) to develop and test changes.
- [Integrate an application](/docs/application-integration) using OAuth and OpenID Connect.

## How sign-in works

Auth verifies your credentials directly. Applications redirect you here to sign in and approve access. You never need to enter your Auth password in a relying application.

- **Session isolation.** Auth keeps its cookie on `auth.amansanoj.com`. Each application manages its own session.
- **Application access.** Applications use [OAuth and OpenID Connect](/docs/oauth-oidc) to request permissions. Review and revoke access in [Applications](/applications).
