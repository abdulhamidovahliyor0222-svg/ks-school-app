# Korean Universities — KS School

**A Telegram Mini App that puts a Korean university's student portal and e-class (Canvas) in English, in your pocket.**

Built for international students at **Kyungsung University** (Busan) — and a catalog of **81 Korean universities** with a waitlist picker for the rest. Unofficial, student-made, not affiliated with or endorsed by any university.

> Every student signs in with **their own** university account. Private data is keyed by the Telegram user id verified from Telegram's WebApp `initData` HMAC, encrypted at rest where it is a credential, and deletable by the student at any time.

---

## ✨ Features

| Area | What it does |
|---|---|
| 🔐 **Sign-in** | Telegram WebApp `initData` verification (HMAC, 24 h freshness, numeric uid) + the student's own portal ID/password. Optional "Stay signed in" stores the password AES-256-GCM sealed. Three wrong passwords pause sign-in before the university's own 5-strike lockout can be used up. |
| 🗓 **Timetable** | Weekly grid parsed from the Kyungsung portal — course, room, professor, credits — with "next class" and "in class now" cards on Home. |
| 📊 **Grades** | Semester GPA, cumulative GPA, GPA history, best/weakest course, graduation-credit planner (general / major foundation / major / electives). |
| ✅ **Attendance** | Present / late / absent counters per course, parsed from the portal. |
| 📢 **Notices** | Portal board notices and e-class announcements in one searchable feed, translated to English (original Korean kept behind a toggle). |
| 📚 **E-class (Canvas)** | One-time 6-digit Google Authenticator code connects the student's e-class session (the app never sees or stores the TOTP seed). Then: assignments with due dates, course announcements, and **course materials** by week (slides, PDFs, handouts) that can be opened or sent to Telegram. |
| 🌐 **Languages** | English-first UI with **Uzbek** and **Russian**; Korean originals available. Client bundle generated from one dictionary (`locales/*.json`). |
| 🤖 **Telegram bot** | Invite links, alerts, bot commands, `/delete`, waitlist notifications, and a branded sticker set. |
| 🎁 **Invites** | Personal invite link + QR code, milestone badges (Campus starter → Campus legend), referral claiming. |
| 🔒 **App lock** | Optional in-app lock (PIN + device biometrics where available) on top of Telegram's own session. |
| 🌍 **University picker** | 81-school catalog grouped by region, Kyungsung ready today; other schools can join the waitlist and get a Telegram message when they open. |
| 🧪 **Demo mode** | `?demo=1` runs the whole Mini App against bundled mock data in `public/demo.js` — no server, no account. |

---

## 🏗 Architecture

```
Telegram (Mini App + Bot)
        │  initData (HMAC) · /tg/webhook
        ▼
┌────────────────────────────────────────────────────────────┐
│  Cloudflare Worker  (worker.js)                            │
│  · static assets from public/  (ASSETS binding)            │
│  · /api/*   Mini App JSON API (session = HMAC token)       │
│  · /tg/*    Telegram bot webhook · /private/* machine API  │
│  · cron     feeds, digest, keep-alive, purge expired rows  │
└───────┬───────────────┬─────────────┬───────────┬──────────┘
        │               │             │           │
   ┌────▼────┐   ┌──────▼─────┐  ┌────▼────┐ ┌────▼─────┐
   │  D1     │   │  KV (board │  │ Workers │ │ Sentry   │
   │ per-user│   │ cache, tr  │  │   AI    │ │ (errors, │
   │ user_kv │   │ cache)     │  │ (+EXAONE│ │ optional)│
   └─────────┘   └────────────┘  │  tr)    │ └──────────┘
                                 └─────────┘
        │  server-side portal + e-class adapters (ks.js)
        ▼
  portal.ks.ac.kr  ·  eclass.ks.ac.kr (Canvas)
```

### Source map

| Path | Role |
|---|---|
| `worker.js` | Worker entry: routing, auth (Telegram initData + app session), API handlers, bot webhook, cron, static asset hosting. |
| `ks.js` | Kyungsung University portal + e-class (Canvas) login flow and HTML parsers (timetable, grades, attendance, notices, assignments, files). |
| `store.js` | `UserStore` — per-user D1 key-value store (`user_kv`) with TTL, sealed fields, caching; users, guards, outbox, invites. |
| `vault.js` | AES-256-GCM credential vault (`CRED_KEY` + rotation via `CRED_KEY_OLD`, uid bound as AAD, key-id tagged envelopes). |
| `tr.js` | Korean → English translation pipeline: glossary → Workers AI LLM (→ optional EXAONE), KV-cached. |
| `universities.js` / `waitlist.js` | 81-university catalog, regions, readiness, waitlist. |
| `referrals.js` / `names.js` / `qr.js` | Invite codes, badges, display names, QR SVG. |
| `metrics.js` / `stickers.js` / `sentry.js` | Screen counters, Telegram sticker set, optional Sentry reporter. |
| `i18n.js` / `locales/*.json` | Bot + Mini App strings (en/uz/ru). |
| `public/` | The Mini App itself — vanilla JS/CSS, no framework, no build step: `index.html`, `app.js`, `logic.js`, `i18n.js`, `locales.js` (generated), `demo.js`, `tokens.css`, `app.css`, icons, illustrations. |
| `migrations/` | D1 SQL migrations (`0001`–`0006`). |
| `test*.mjs`, `ui.test.mjs` | Node test scripts (parsers, security, lockout, OTP replay, invites, etc.) and a headless-Chrome UI test. |
| `scripts/` | Build helpers: locales bundle, asset stamping, icon/locale checks, QA screenshots. |
| `docs/BACKEND.md` | Detailed backend API notes (endpoints, item shapes, sync flow). |
| `design/` | Design tokens and UI foundations. |

---

## 🧰 Stack

- **Runtime:** Cloudflare Workers (ES modules) · D1 (SQLite) · KV · Workers AI
- **Frontend:** Telegram WebApp SDK, vanilla JavaScript + CSS custom properties, self-hosted icons (Phosphor MIT) and Fluent Emoji artwork — no CDN, no framework
- **Tests:** plain Node scripts using `node:sqlite` as a D1-compatible mock; headless Chrome for the UI test
- **CI:** GitHub Actions — ready-to-use workflow at [`docs/github-actions-ci.yml`](docs/github-actions-ci.yml); move it to `.github/workflows/ci.yml` to enable it

---

## 🚀 Getting started

**Requirements:** Node.js **24+** (tests use `node:sqlite`), a Cloudflare account with Workers + D1 + KV, and a Telegram bot (BotFather).

```bash
git clone https://github.com/abdulhamidovahliyor0222-svg/ks-school-app.git
cd ks-school-app
npm install                 # installs wrangler (devDependency)

# 1. Create the D1 database and paste its id into wrangler.toml → [[d1_databases]].database_id
npx wrangler d1 create ks-school-users

# 2. Apply migrations (local / remote)
npx wrangler d1 migrations apply ks-school-users --local
npx wrangler d1 migrations apply ks-school-users --remote

# 3. Set Worker secrets (names only — never commit values)
npx wrangler secret put BOT_TOKEN          # Telegram bot token, also verifies initData
npx wrangler secret put SESSION_SECRET     # signs app session tokens (required)
npx wrangler secret put CRED_KEY           # base64 32-byte AES-256-GCM key
npx wrangler secret put SID_HASH_KEY       # HMAC key for the student-ID hash
npx wrangler secret put PW_FP_KEY          # HMAC key for the rejected-password fingerprint
# optional: CRED_KEY_OLD, PUSH_TOKEN, PRIVATE_PUSH_TOKEN, TG_WEBHOOK_SECRET, EXAONE_API_KEY, SENTRY_DSN

# 4. Run locally
npx wrangler dev

# 5. Deploy
npx wrangler deploy
```

Open the app with `?demo=1` to explore the UI with bundled mock data (no Worker required) — serve `public/` with any static server, or use `devserver.mjs`.

### Configuration (`wrangler.toml`)

| Var | Purpose |
|---|---|
| `APP_ORIGIN` | Public origin of the Worker. |
| `BOT_USERNAME` / `BOT_USERNAME_OLD` | Bot used in invite links (old username kept for link migration). |
| `EXAONE_KEY_EXPIRES` | Optional LG EXAONE key expiry (after it, translation falls back to Workers AI). |
| `OWNER_UID` | Telegram uid of the operator (owner-only debug/migration endpoints). Set at deploy time. |

---

## 🧪 Tests

```bash
npm test          # parser, security, lockout, OTP replay, invites, metrics, e-class flow… (Node only)
npm run test:ui   # headless Chrome UI test against ?demo=1 (needs Chrome/Chromium)
npm run check:i18n
npm run build:locales   # rebuild public/locales.js + restamp asset hashes in public/index.html
```

The test suite mocks portal, Canvas and Telegram; no real credentials or network calls are used.

---

## 🔐 Privacy & security model

- **Identity:** every `/api/*` request carries `x-init-data`, verified against the bot token (HMAC-SHA256, 24 h freshness). The Telegram uid is the only key for private rows.
- **Sessions:** signed, expiring tokens; per-user data access is always scoped `WHERE uid = ?`.
- **Secrets at rest:** the portal password (opt-in "Stay signed in") and the e-class session are sealed with AES-256-GCM; the uid is authenticated data, so a ciphertext copied into another row does not decrypt.
- **Never stored:** TOTP seeds, authenticator codes, another student's data. Student IDs are only kept as HMAC hashes for the login guard.
- **Login guard:** 15 min after the first wrong password, 1 h after the second, hard stop after the third — before the university's own lockout is reached.
- **Data lifecycle:** students can sign out, forget the saved password, disconnect e-class, or delete everything (`/api/account/delete` or `/delete` in the bot). Accounts idle for 180 days are erased.
- **No secrets in the repo:** all tokens and keys are Cloudflare Worker secrets; `.dev.vars`, `.env*`, `node_modules/`, `.wrangler/` are git-ignored.

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

---

## 📄 License

[MIT](LICENSE) — free to use, learn from and build on. Third-party assets (Phosphor Icons, Fluent Emoji) are MIT-licensed; see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

> Korean Universities is an independent student project. It is not run, sponsored or endorsed by Kyungsung University or any other university. Names and marks belong to their owners.
