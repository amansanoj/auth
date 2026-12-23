---
title: Overview
description: Purpose, design principles, and ecosystem role of Auth.
---

Auth (`https://auth.amansanoj.com`) is the centralized, independent identity and authorization platform for the Aman Sanoj product ecosystem.

## Purpose

Users own their identities directly inside Auth without relying on external social identity providers (Google, GitHub, Apple, Microsoft, or Discord). Auth acts as the single identity provider and OAuth 2.1 / OpenID Connect authorization server for relying applications such as Parts (`https://parts.amansanoj.com`).

## Core Principles

- **Independence:** Zero external social login providers or third-party identity SaaS dependencies.
- **Strict isolation:** Host-only session cookies on `auth.amansanoj.com` are never shared across `*.amansanoj.com` subdomains.
- **Standards compliance:** OAuth 2.1 (Authorization Code + mandatory PKCE `S256`), OpenID Connect Core 1.0, RFC 8707 resource indicators, RFC 9068 JWT access tokens, and WebAuthn passkeys.
- **Minimal recurring cost:** Serverless execution on Cloudflare Workers and D1.
