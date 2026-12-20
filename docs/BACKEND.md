# ks-school-app: backend API notes (for the UI)

Every student signs in with their own Kyungsung account; the Worker stores each user's data under their verified Telegram id. n8n only orchestrates public boards.

## Secrets (multi-user)
Set with `wrangler secret put <NAME>`. `/health` reports which are present, never their values.

| Secret | Purpose |
|---|---|
| `BOT_TOKEN` | Telegram bot token; also verifies `initData` |
| `CRED_KEY` | Base64 32-byte AES-256-GCM key for saved passwords, e-class sessions, the session flow and grades (`items:portal`) |
| `CRED_KEY_OLD` | Previous `CRED_KEY` while rotating; rows carrying its key id still open and are re-sealed |
| `SESSION_SECRET` | Signs app session tokens. Required — there is no `BOT_TOKEN` fallback: sign-in fails closed (503) without it |
| `SID_HASH_KEY` | HMAC key for the student-ID hash used by the login guard (the raw ID is never stored) |
| `PW_FP_KEY` | HMAC key for the saved-password fingerprint (the password itself is never stored in this row) |
| `PUSH_TOKEN` / `PRIVATE_PUSH_TOKEN` | Machine endpoints; the private token also reveals owner-only error detail |
| `EXAONE_API_KEY` | Optional Korean→English translation |

Rotating `CRED_KEY`: set `CRED_KEY_OLD` to the current value, set the new `CRED_KEY`, deploy. Rows are re-sealed with the new key as they are read; remove `CRED_KEY_OLD` afterwards. A row that cannot be opened is logged with its key name, masked user id and reason (never its content) and the account is marked `needs_password`, so the student is asked again instead of losing data silently.

Lockout: 15 minutes after the first wrong password, 1 hour after the second, and a hard stop after the third (no portal request at all, app-wide for that student ID). Clear it for one student with `POST /admin/reset-login` and `{"sid":"…"}` plus the operator token. Accounts idle for six months are erased by the daily cron.
Mini-app calls send the header `x-init-data: Telegram.WebApp.initData`.

## Private sync
- `GET /api/feed`: unchanged. It also returns new fields:
  - `sync: { due, everyMin: 30, passwordSet }`
  - The app should call `POST /api/sync` on open when `due` (the server no longer syncs in the background). A `running` status older than 3 min is reported as `error` ('interrupted').
- `POST /api/sync`: runs a sync now and waits for it, which takes about 10–25 s.
  - It returns `{ ok, status, throttled?, nextAllowedAt?, portal, eclass, privateSync }`.
  - It is limited to one run per 30 minutes; a call inside the window returns `throttled: true`.
- `POST /private/otp` (alias `POST /api/otp`): body `{ "code": "123456" }`.
  - Returns `{ ok:true, eclass:{items,added} }` on success.
  - Returns `{ ok:false, wrong:true }` if the code is wrong, so ask again.
  - Returns `{ ok:false, error }` if no login is pending. The pending login is kept for 10 minutes.

### `state.privateSync` fields
| field | meaning |
|---|---|
| `status` | `idle`, `running`, `ok`, `otp_needed`, `error`, `needs_password` or `login_blocked` |
| `message` | Human-readable detail. On `otp_needed` it reads "Enter the 6-digit Google OTP code for e-class". |
| `lastRunAt` / `nextAllowedAt` | ISO times of the 30-minute throttle window |
| `lastSynced` | ISO time of the last success |
| `portal` | `{ ok, at, items, added, errors[] }` |
| `eclass` | `{ ok, at, items?, added?, otp_needed?, skipped?, error? }` |

UI flow:
- `otp_needed`: show a 6-digit input, then POST `/private/otp`.
- `login_blocked`: show "Portal rejected the password. Update it in Cloudflare." Auto-login stays paused until the secret changes, which protects against the 5-strike lockout.
- `needs_password`: the secret is not set yet.

### Item types (in `items.portal` and `items.eclass`)
- **portal**
  - `timetable`: `title`, `course`, plus either `day` (Mon..Sun), `start`, `end` (period) and `room` for grid layouts, or `professor`, `credits`, `desc` (time text) and `room` for list layouts.
  - `grade`: `title`, `score` (e.g. "A+ · 4.5"), `credits`, `date` (term).
  - `attendance`: `title`, `status` (e.g. "present 10 · absent 1 · late 0"), `score` (rate, if given).
  - `notice`: student-portal board items with `title`, `date`, `url`.
- **eclass**
  - `assignment`: `title`, `course`, `due` (ISO), `status`, `url`.
  - `grade`: either a course total (`score`, e.g. "91%") or a graded assignment (`score` "8/10").
  - `announcement`: `title`, `course`, `date`, `desc`, `url`.

## Machine endpoints (Bearer PRIVATE_PUSH_TOKEN)
- `POST /private/run`: the n8n trigger. It uses the same 30-minute throttle and lock. It never asks for an OTP: it reuses a saved e-class session (kept for up to 12 h) or skips e-class.
- `GET /private/debug`: page shapes (titles and table headers) from the last portal run, for tuning the parsers.

## E-class AI proxy (placeholder)
- The e-class session (cookies) is saved in KV for 12 h after a successful OTP login. Each sync and each proxy call refreshes it.
- `POST /private/eclass-ai` (initData auth). Body: `{ "url": "<absolute URL or path>", "method": "POST", "body": {..} | "raw string" }`.
  - The proxy adds the saved cookies, plus the XSRF and xn_api_token headers when those exist.
  - It returns `{ ok, status, contentType, body }`.
  - Errors:
    - `501 not_configured`: the Worker var `ECLASS_AI_PREFIXES` is not set yet. Set it to the AI tool's URL prefix(es), comma-separated, once the endpoint is known.
    - `409 no_session` / `409 session_expired`: run a sync and enter the OTP again.
    - `400 url not allowed`: the URL is outside the allowlist.

## Added 2026-11-03
- `/api/feed` → `eclass: { connected, aiConfigured }`.
- Items may carry `ko: { field: originalKorean }` (English is in the normal fields) and `trv`. Translation: tr.js (glossary → Workers AI LLM, KV cache `tr2:<sha1>`).
- OTP: the in-app banner posts `/api/otp {code}`. AI screen: More → E-class AI (`sub=ai`), Home shortcut.
