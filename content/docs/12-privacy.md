---
title: Privacy and data handling
description: How Auth uses your account information and what you can export or delete.
---

Auth verifies your identity and shares information with applications you authorize. Each application manages its own data.

## Account information

Auth stores your name, email address, verification status and account role. Depending on how you sign in, it also stores a password hash, passkey public keys, an encrypted authenticator secret and recovery code records. Your passkey private key stays with your device or passkey provider.

## Sessions and activity

A cookie on auth.amansanoj.com identifies your session. Auth records session expiry, IP addresses and browser information to help you review sign-ins and investigate unexpected activity. Signing out ends access through that session. Security activity can remain visible after a session ends.

## Connected applications

Auth records the permissions you grant. An application may receive your account identifier, name or email address based on those permissions. Disconnecting an application stops future access through that grant. An access token already issued can remain valid until it expires.

## Service providers

Cloudflare runs Auth, stores account records and delivers verification and recovery emails. For password breach checks, Auth sends the first five characters of a password hash to Have I Been Pwned. Your browser requests fonts from Google Fonts, which receives your IP address and browser request headers.

## Export and deletion

Your JSON export includes your profile, passkey details, connected applications and up to 100 recent security events. Keep the download private.

Deleting your account removes your Auth identity and linked sign-in methods. Copies may remain in database backups until they expire. Data held by other applications stays with those applications. Contact each application separately to request deletion. The last administrator must arrange another administrator before deleting their account.
