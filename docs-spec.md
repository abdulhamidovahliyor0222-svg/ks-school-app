# Build spec: KS School Updates → multi-user (any Kyungsung University student)

**For:** an external coding agent (Freebuff). **Owner:** Ali. **Status:** spec plus an untested backend draft. **Do NOT deploy.**

## 0. Ground rules (hard constraints)
- Do not run `wrangler deploy`, do not run `wrangler d1 migrations apply --remote`, and do not create remote resources. Make no BotFather or Telegram API changes and send no messages.
- Never print, log, echo or commit secrets or passwords. Secrets are Worker secrets only, set by Ali.
- Never log in to the real Kyungsung portal or e-class. Every test uses mocked `fetch`.
- Never store TOTP seeds and never generate OTP codes. The student types each code.
- Never retry a rejected login automatically.
- The UI is English-first. Korean originals stay available behind a "Show original" toggle.

## 1. Current project (single owner)
**Code locations**
- Source: `/workspace/ks-school-app/` on Ali's box. It is not a git repo.
- Working copy for this build: `/workspace/ks-school-multi/`.
  - Git branch `main` is the untouched baseline.
  - Branch `multi-user` holds the WIP draft from section 9.

**Runtime**
- One Cloudflare Worker, `ks-school-app`, at https://ks-school-app.allen-ali.workers.dev. Telegram bot: @kyungsung_updates_ali_bot.
- `worker.js` is the API and also serves the mini app from `public/` as static assets:
  - `public/index.html`, `app.js` (about 100 KB, vanilla JS), `app.css`, `logic.js` (pure helpers), `demo.js` (mock API, enabled with `?demo=1`).
- Storage: one KV namespace (`KV`) and Workers AI (`AI`).

**Owner allowlist.** `verifyInitData(initData, BOT_TOKEN, ALLOWED_USER_ID)` rejects anyone except Ali. On top of that, `/api/login` compares the typed ID and password against the secrets `KS_PORTAL_ID` and `KS_PORTAL_PASSWORD`. That issues an HMAC session token, `v1.uid.exp.epoch.sig` with a global `auth:epoch`. The webhook answers everyone else with "This bot is private".

**Portal sync (`ks.js`)**
- `portalLogin` flow:
  1. POST to `portal.ks.ac.kr/user/login.do`.
  2. Bandi SSO, then `agentProc` sKey.
  3. SSO into apps, sugang and kscms.
  4. Load the menu.
- `scrapePortal` reads timetable, grades, attendance and student notices.
- A rejected password throws `LoginFailed`. The app then stores `portal:lock` (a password fingerprint) and pauses until the secret changes.
- Sync is limited to once per 30 minutes.

**E-class (Canvas, `canvas.ks.ac.kr`)**
- `eclassStart(jar)` follows the SSO from the portal session.
- When the Google Authenticator page appears, `eclass:pending` is stored for 10 minutes. The user types the code, which goes to `/api/otp`, then `eclassSubmitOtp`.
- A second code may be requested.
- Loading is a step-wise flow (`eclass:flow`, stages verify → lms/portal → courses → assign → ann). Each step stays under the free plan's 50-subrequest limit.
- The session jar `eclass:jar` is kept for 12 hours. A keep-alive cron runs every 30 minutes.

**Storage.** Everything is in global KV keys (`state`, `items:<tab>`, `eclass:jar`, `contacts`, …), so there is no per-user separation at all.

**Translation (`tr.js`)**
1. A fixed dictionary.
2. Workers AI: gemma-4-26b, then llama-3.3-70b, then m2m100.
3. Results are cached in KV `tr2:<sha1>`.

Items keep the Korean text in `it.ko[field]`.

**Tests.** Plain node scripts run with `node <file>`: `test.mjs`, `test-ks.mjs`, `test-otp-replay.mjs`, `test-tr.mjs`, `test-att.mjs`, and `ui.test.mjs` (headless Chrome on the demo). Keep the parser and e-class replay tests green.

## 2. Target architecture
- **Identity:** every `/api/*` request carries the header `x-init-data`. The server verifies the Telegram WebApp HMAC, rejects data older than 24 hours, and requires a numeric user id. The Telegram user id (`uid`) is the only key for private data. Remove `ALLOWED_USER_ID`.
- **Storage:** move per-user data to **D1**. KV's free tier allows only about 1,000 writes a day, which does not scale. Public campus board items stay shared in KV.
  - Wrap storage in a `UserStore(env, uid)` with a KV-like interface: `get`, `put` with TTL, `delete`, `wipe`.
  - Every SQL statement must be scoped `WHERE uid = ?`.
  - Cache reads within a request. The free plan allows about 50 D1 queries per invocation.
- **Sessions:** keep the HMAC token. Use a per-user epoch so logout invalidates only that user. `SESSION_SECRET` is a secret.
- **Cron (free plan):** keep two triggers.
  - `0 23,4,10 * * *`: board check and expired-row purge.
  - `*/5 * * * *`: each tick does ONE of the following, rotating: continue one user's e-class flow step, drain the notification outbox (about 20 messages), or run keep-alive for about 10 users whose session is older than 55 minutes.
- **Notifications:** `chat_id` is the user's `uid`.
  - New public board items are fanned out through the D1 `outbox` table and filtered by each user's `prefs` (paused or alerts).
  - New private items (grades, assignments) go only to that user.

## 3. Sign-in, credentials, lockout safety
- `POST /api/login {id, password, keep}` requires accepted consent (section 5).
  - Validate `id` with `/^[A-Za-z0-9]{4,20}$/` and a password of 128 characters or less.
  - Allow one sign-in at a time per user (busy flag, 90 s).
- It performs a **real portal login** with a **fresh cookie jar**. Never share or reuse cookies across users. On success it runs the first scrape in the same request.
- **Stay signed in** (one toggle):
  - ON: a 30-day session. `{id, pw}` is saved encrypted so background or one-tap sync works.
  - OFF: a 12-hour session. Only `{id}` is saved, and each sync asks for the password, which is used once and not stored.
  - Prefer sessions over passwords where possible. Portal sessions last minutes, so the e-class jar is the long-lived artifact.
- **Encryption at rest:**
  - AES-256-GCM. The key is the secret `CRED_KEY` (base64, 32 bytes). Use a random 12-byte IV and AAD = `ks-cred-v1:<uid>`, so a ciphertext copied into another user's row fails to decrypt.
  - Seal the rows `cred`, `eclass:jar`, `portal:jar`, `eclass:pending` and `eclass:flow`, because cookies are credentials too.
  - Never log or return plaintext.
  - The 500-error handler must redact `userPass=`.
- **Lockout guard.** Kyungsung locks an account after 5 wrong passwords.
  - Never retry a rejected password. After **every** rejection, block further attempts for 15 minutes, then 1 hour, then 24 hours.
  - The block is stored both per user (`login:guard`) and per student ID (D1 `login_guard` keyed by an HMAC of the ID). That way another Telegram account cannot burn someone's attempts.
  - Reset the guard on success.
  - If a *saved* password is rejected: delete it, set `portal:lock` (fingerprint), and tell the student to sign in again. Never try it again in the background.
  - Return `{error:'wrong'|'locked', retryAt, retryInSec, fails}`, and the UI shows a countdown.
  - A non-password portal failure (menu or SSO hiccup, timeout) shows a friendly message from `portalReason` and does not count as a failure.
- **Student ID binding:** the D1 `users.sid_hash` column is unique.
  - If a student ID signs in from a new Telegram account, wipe the old account's data.
  - If one Telegram user switches to a different student ID, clear their private data first. Never mix two students' data.
- **Rate limits:**
  - Sync: once per 30 minutes per user.
  - E-class connect: once per 2 minutes.
  - OTP: at most 3 wrong codes per request, then stop.
  - Board check: once per 2 minutes globally.
  - E-class AI proxy: 30 per hour per user.

## 4. One-time e-class connection
- `POST /api/eclass/connect {password?}`:
  - It reuses the portal jar from the sign-in or sync (kept for 15 minutes) to avoid a second login.
  - Otherwise it logs in with the saved or typed password, through the guard.
  - Then it calls `eclassStart`. If an OTP is needed, it stores `eclass:pending` (10 min, sealed) and returns `otp_needed` with `otpExpiresAt`.
- `POST /api/otp {code}` (6 digits) calls `eclassSubmitOtp`. It handles "one more code", and then the step-wise loading flow (`POST /api/sync/continue`, driven by the UI, with cron as backup).
- The session is kept as long as legitimately possible:
  - Save the jar for 12 hours and refresh it on each use.
  - Keep-alive cron pings `api/v1/users/self` and re-saves the refreshed cookies.
  - Track `users.eclass_until` and `alive_at`.
- On 401 or redirect: drop the jar, mark `eclass.expired`, and send the user a single Telegram message with a "Reconnect e-class" web_app button (`/?connect=eclass`), respecting their alert settings.
- `POST /api/eclass/disconnect` deletes the jar, the pending request and the flow.

## 5. Consent, privacy, delete
- `GET /api/me` needs only initData. It returns `{consent, consentVersion, signedIn, configured}`.
- `POST /api/consent {accept:true, version}` stores `{v, at}`. Login without the current version returns 428.
- The consent screen appears before the first sign-in and whenever the version changes. It must state:
  - **Unofficial:** this is a student-made app, not affiliated with or endorsed by Kyungsung University.
  - **What is stored:** the student ID; the password only if "Stay signed in" is on, and then encrypted; the e-class session cookies, encrypted; and the synced timetable, grades, attendance, assignments and notices, plus settings.
  - **What is never stored:** Authenticator secrets or codes.
  - **Why:** to show their own data in English and send their own alerts.
  - **Where:** Cloudflare (Workers/D1). The translation provider (LG EXAONE or Workers AI) receives course and notice text only, never credentials.
  - **How to delete:** anytime, from More → Account & privacy, or with `/delete` in the bot.
  - **Contact:** Ali.
  - Checkboxes: "I agree" and "I am 14 or older" (PIPA).
- `POST /api/account/delete {confirm:'DELETE'}` needs only initData, so it works even when signed out or locked out.
  - It logs out the portal jar (best effort), unbinds the student ID, and deletes every `user_kv`, `outbox` and `users` row.
  - Keep `login_guard`; it holds only an HMAC and no personal data.
- `GET /api/account` returns the masked ID, whether a password is saved, e-class status and until, the consent date and the session expiry. `POST /api/account/forget-password` removes the saved password.
- `POST /api/logout` bumps the epoch, removes the saved password, logs out the portal jar, and drops the e-class session (local data stays until deletion).
- Debug page dumps (raw HTML) are stored **only** for `OWNER_UID` (Ali). Never store them for other students.

## 6. Premium UI (match existing style)
Use the existing design tokens in `app.css`:
- Colours: violet `#7B3FE4`, pink `#FF5FA2`, mint `#3DF5C4`, blue, amber; dark background `#0B0820`, light background `#F3F1FF`.
- Inter font, glass cards, mesh and orbs, spring animations, Telegram haptics, light and dark themes.

Screens to build or update:
1. **Consent**: a hero mark, 4 icon cards (What we store / Why / How it's protected / Your controls), an "Unofficial app" badge, two checkboxes, "Agree & continue", and a full notice in a sheet.
2. **Sign-in** (rework `showLogin`):
   - "Sign in with your Kyungsung portal account".
   - The ID and password fields, with the existing eye toggle.
   - A "Stay signed in" switch with a one-line explanation.
   - Animated progress steps: Connecting → Signing in → Loading timetable & grades → Done.
   - Lockout countdown and an explanation of the 5-try policy, plus a link to reset the password on portal.ks.ac.kr.
3. **E-class connect** (the onboarding step after the first sign-in, also reachable from More, the banners and `?connect=eclass`):
   - 3 steps: Connect, open Google Authenticator, type the code.
   - A 6-box OTP input (`autocomplete=one-time-code`) with a countdown ring.
   - States for "one more code", wrong code (attempts left), and stopped after 3.
   - A success screen with confetti, plus "Skip for now".
4. **Password prompt sheet**, shown when a sync or connect returns `needs_password`. It has a "Remember (encrypted)" option.
5. **More → Account & privacy**: masked ID, saved-password status, Forget password, e-class status with Reconnect or Disconnect, privacy notice, Sign out, and a red **Delete my account & data** button with a sheet where the user types DELETE.
6. **Gate**: replace the "Private app" text with "Open from @kyungsung_updates_ali_bot".

Also:
- Update `demo.js` with mocks for every new endpoint, and add `ui.test.mjs` screenshots at 390×844 in light and dark for each new screen.
- Show "Unofficial · not affiliated with Kyungsung University" in the About screen and the footer.

## 7. Translation: LG K-EXAONE 2.5
- Endpoint `https://api.exaone.ai/v1/chat/completions`, model `k-exaone_v2.5`, OpenAI-compatible, `Authorization: Bearer $EXAONE_API_KEY`.
  - The key is a new secret on this Worker. Ali sets it from the key he already uses for Busan Pocket.
  - Never print the key.
- The free tier allows about 1 request per second. Keep a gap of at least 1,050 ms between calls.
- Batch about 12 strings per request:
  - The system prompt includes the existing glossary, keeps numbers, codes, dates and URLs, and romanizes Korean names.
  - The input is a JSON array, and the reply must be a JSON array of the same length.
  - Use `reasoning_effort:'low'`, temperature 0.1, and `max_tokens ≈ 600 + 220·n`.
  - Strip `<think>`.
- Fallbacks:
  - Use the existing Workers AI chain on any failure.
  - Back off for 1 hour on 401/403 and for 60 s on 429/5xx.
  - After `EXAONE_KEY_EXPIRES`, which is `2026-12-06`, skip EXAONE entirely.
- Cache results in D1 `tr_cache(h, en, src)`, falling back to reading the legacy KV `tr2:`. Translate unique strings once.

## 8. Migrations (write, do NOT apply remotely)
`migrations/0001_multi_user.sql` (already drafted) creates these tables:
- `users`: uid PK, sid_hash UNIQUE, prefs, eclass_until, alive_at
- `user_kv`: uid, k, v, exp; PK (uid, k)
- `login_guard`
- `outbox`
- `tr_cache`

Local tests may apply it to an in-memory database (`node:sqlite`, see `d1mock.mjs`) or to miniflare local D1. List any further migrations in the final report.

**Owner migration:** `POST /admin/migrate-owner` (Bearer `PUSH_TOKEN`).
- It is idempotent. It copies Ali's KV `state` (alerts, paused, sync info), `items:eclass`, `items:portal`, `contacts` and `eclass:jar` (re-sealed) into `UserStore(OWNER_UID)`.
- Leave the old keys in place so it can be rolled back.
- Ali then sees the consent screen and signs in once with his own password. Do not copy the `KS_PORTAL_PASSWORD` secret into storage.

## 9. WIP already on branch `multi-user` (untested; review, finish or replace)
- `store.js`: UserStore (D1 or KV prefix), sealed rows, users index, guard, outbox, flow listing.
- `vault.js`: AES-GCM seal and open with uid AAD.
- `worker.js`: full rewrite covering sections 2–5 and 7 (`handleLogin`, `guardedLogin`, `runPrivateSync`, `eclassConnect`, `submitOtp`, `continueEclass`, `eclassKeepAlive`, `cronTick`, `drainOutbox`, `wipeUser`, `migrateOwner`, account endpoints).
- `ks.js`:
  - `scrapePortal(creds)` no longer falls back to a default ID.
  - New `scrapePortalJar(jar, menu)`.
- `tr.js`: EXAONE batching and the D1 cache.
- `wrangler.toml`: D1 binding (placeholder id), new crons, vars, and a list of secret names.
- `migrations/0001_multi_user.sql` and `d1mock.mjs`.
- **The UI has not been started.** The old tests (`test.mjs`, `test-ks.mjs`, and the keep-alive part of `test-tr.mjs`) still use the old single-owner signatures and must be ported.

## 10. Required tests (all offline, mocked portal and e-class, `npm test`)
1. initData checks: missing gives 403, bad signature gives 403, expired gives 403, a non-numeric id is rejected, and any valid user is accepted without an allowlist.
2. **Isolation:**
   - Users A and B both sign in (mock portal with different IDs and data). B's `/api/feed`, `/api/account`, `/api/contacts`, `/api/otp` and `/api/sync/continue` never return or modify A's rows.
   - A session token for A combined with B's initData gives 401.
   - A sealed row copied from A to B fails to decrypt.
   - Deleting B leaves A intact.
3. Encryption: the raw D1 `v` for `cred` and `eclass:jar` never contains the password or the cookie value. A test greps every row.
4. Lockout:
   - One wrong password returns 401 with `retryAt`. A second try within 15 minutes returns 429 and makes **zero** portal fetches.
   - The guard follows the student ID across Telegram accounts.
   - A rejected saved password is deleted and never retried by sync or cron.
   - Success resets the guard.
5. Consent required (428). Delete works while signed out and removes all rows.
6. E-class:
   - Connect reuses the sign-in jar (no second login POST).
   - OTP gives a continue flow and then a connected state. The "one more code" path works. 3 wrong codes stop the request.
   - Keep-alive renews the session, and on expiry drops it and sends one notification.
   - Each invocation stays under 45 subrequests.
7. Logout invalidates only that user's sessions.
8. Outbox fan-out respects paused and alerts.
9. The owner migration copies the data and is idempotent.
10. EXAONE: a batch is parsed. The fallback runs when the API returns 500 or 401 or the key has expired, and the key never appears in logs.
11. Local end-to-end: run `wrangler dev --local`, which uses local D1 with the migration applied locally, plus a mock portal server or `fetch` stub. Drive consent → sign-in → feed → e-class connect → OTP → continue → delete through HTTP using fabricated initData signed with a test bot token. No real credentials are used.
12. UI: headless screenshots of the new screens. Keep existing UI tests green.

## 11. Deploy steps (for Ali to approve later; the agent must NOT run them)
1. `npx wrangler d1 create ks-school-users`, then put the id into `wrangler.toml`.
2. `npx wrangler d1 migrations apply ks-school-users --remote`.
3. Set the secrets by piping from files, never echoing them: `CRED_KEY` (generate with `openssl rand -base64 32`), `SESSION_SECRET`, `EXAONE_API_KEY`. `BOT_TOKEN`, `PUSH_TOKEN`, `PRIVATE_PUSH_TOKEN` and `TG_WEBHOOK_SECRET` already exist.
4. Set the var `OWNER_UID` (Ali's Telegram id).
5. `npm test`, then `npx wrangler deploy`.
6. `POST /admin/migrate-owner`, then `POST /admin/setup` (sets the default menu button for all users and the commands `/start` and `/delete`).
7. Check `GET /health`. Ali signs in. Then test with 2–3 friends before announcing.
8. Delete the old secrets (`KS_PORTAL_PASSWORD`, `KS_PORTAL_ID`, `ALLOWED_USER_ID`, `ALI_CHAT_ID`) and the old KV keys.

## 12. Open risks (flag to Ali)
- **University terms of service:** automated sign-in and scraping on behalf of other students may break Kyungsung IT rules. Get informal OK from the international office or IT before announcing. The app must keep its "unofficial" labelling.
- **PIPA:** passwords and grades are personal data, and grades may count as sensitive.
  - Requirements: explicit consent, a privacy notice naming the overseas processor (Cloudflare) and the AI translators, a deletion path, and minimal retention.
  - Ali becomes the data handler. Consider a 6-month inactivity auto-delete.
- **E-class session lifetime:** this is unknown. Canvas or the SSO may end sessions in hours regardless of keep-alive. "One-time" therefore means one code per session lifetime, and reconnects will need a code.
- **Free-plan limits:** 50 subrequests and about 50 D1 queries per invocation, and 100k D1 writes a day. Keep-alive covers about 100+ users per hour. Beyond that, use Workers Paid ($5/month).
- **Portal allows one session:** a sync can kick the student out of a portal web session they have open (existing behaviour).
- **EXAONE key expires 2026-12-06** and the fallback is Workers AI.
- **Account takeover risk** if a student's password leaks. Mitigations are the student-ID binding and the guard.
