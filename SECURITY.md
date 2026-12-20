# Security Policy

Korean Universities (KS School) handles student grades, timetables, attendance and (opt-in, encrypted) portal credentials. We take every report about this repository, the Worker deployment and its Telegram bot seriously.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security problems.**

Use GitHub's private vulnerability reporting (**Security → Report a vulnerability** on this repository) and include:

- the affected URL, endpoint, file or commit,
- clear reproduction steps (a curl command or screenshots help),
- the potential impact (what data or action could be reached),
- whether you found it on the live app, the Telegram bot, or in local code.

We aim to acknowledge reports within **48 hours** and to follow up with a fix or mitigation timeline. Please give us reasonable time to fix the issue before public disclosure, and only test against accounts and data you own.

## Scope

In scope:

- the deployed Worker app and its `/api/*` endpoints,
- the Telegram bot webhook (`/tg/webhook`),
- the source code in this repository.

Out of scope: volumetric / denial-of-service attacks, spam, social engineering, and findings that only affect the public demo mode (`?demo=1`) which uses fictional data.

## Security design (what this repo already does)

- **Telegram identity** — every `/api/*` request must carry the WebApp `x-init-data` header, verified with the bot token (HMAC-SHA256, ≤ 24 h freshness, numeric uid). The Telegram uid is the only key for private data; every query is scoped to it.
- **Per-user isolation** — private items live in D1 keyed by uid (`user_kv`, users, invites); one student cannot read or write another student's rows.
- **Encryption at rest** — saved portal passwords and e-class sessions are sealed with AES-256-GCM (`CRED_KEY`, optional rotation via `CRED_KEY_OLD`, key-id tagged envelopes, uid bound as additional authenticated data).
- **Minimal storage** — TOTP (Google Authenticator) seeds are never stored; student IDs are kept only as HMAC hashes for the login guard; a rejected password is kept only as an HMAC fingerprint. Plaintext passwords are never logged or returned.
- **Login guard** — sign-in pauses for 15 minutes after the first wrong password, 1 hour after the second, and stops after the third, so the app can never burn the university's own 5-strike lockout.
- **Secrets stay out of the repo** — `BOT_TOKEN`, `SESSION_SECRET`, `CRED_KEY`, `PUSH_TOKEN`, `PRIVATE_PUSH_TOKEN` and API keys are Cloudflare Worker secrets. `.dev.vars`, `.env*`, `node_modules/`, `.wrangler/` and local caches are git-ignored.
- **Deletion** — students can delete their account and every stored row from More → Account & privacy or with `/delete` in the bot; idle accounts are erased after 180 days.

Thanks for helping keep students' data safe.
