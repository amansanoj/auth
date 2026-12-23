---
title: Privacy and data handling
description: Stored data, external network requests, retention, and deletion.
---

Auth minimizes data collection and never uses third-party analytics or social login trackers.

## Stored data

- Profile name, email address, verification state, and role.
- Password hash (`scrypt`), WebAuthn public keys, encrypted TOTP secrets, and recovery code records.
- Active session metadata (IP address, user-agent, expiry), OAuth consents, and security activity logs.

## External requests

- **Google Fonts:** Browser loads `Instrument Sans`, `Geist`, and `Geist Mono` from `fonts.googleapis.com` / `fonts.gstatic.com`.
- **Breach screening:** Password registration/change sends only the first 5 hex characters of the SHA-1 hash to `api.pwnedpasswords.com` (never the password or full hash).
- **Transactional email:** Verification and password reset links are sent via Cloudflare Email Sending (`EMAIL` binding) from `auth@mail.amansanoj.com`.

## Export and deletion

You can export your identity data as JSON or delete your account from `/profile`. Deleting an Auth account does not automatically delete data stored independently by relying applications.
