---
title: Privacy and data handling
description: Stored data, external network requests, retention, and deletion.
---

Auth minimizes data collection and never uses third-party analytics or social login trackers.

## Data Stored

- Profile name, email address, verification state, and role.
- Password hash (`scrypt`), WebAuthn public keys, encrypted TOTP secrets, and hashed recovery codes.
- Active session metadata (IP address, user-agent, expiry), OAuth consents, and security activity logs.

## External Requests

- **Google Fonts:** Browser loads `Instrument Sans`, `Geist`, and `Geist Mono` from `fonts.googleapis.com` / `fonts.gstatic.com`.
- **Breach Screening:** Password registration/change sends only the first 5 hex characters of the SHA-1 hash to `api.pwnedpasswords.com` (never the password or full hash).
- **Transactional Email:** Verification and password reset links are sent via Cloudflare Email Sending (`EMAIL` binding) from `auth@mail.amansanoj.com`.

## Export & Deletion

You can export your identity data as JSON or delete your account from `/profile`. Deleting an Auth account does not automatically delete data stored independently by relying applications.
