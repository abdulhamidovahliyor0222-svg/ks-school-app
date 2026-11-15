# Round 1 audit: things found but NOT fixed

Fixed in the touched code (see commits): the picker search re-rendered the whole screen on every keystroke (focus and keyboard lost after one character); the Sync sheet's button stayed enabled during `eclass_loading`, so a second tap could queue a duplicate sync.

Bigger items, left for a decision:

1. **`/api/me` does 4 D1 reads per app open.** `userUniversity`, `userLang` and (via `touchUser`) other helpers each call `getUser` separately, plus `userWaitlist`. One `SELECT *` reused for all three, and the waitlist read only when the picker is shown, would cut this to 1–2. This is the biggest D1 read saving available.
2. **`/admin/waitlist` accepts PUSH_TOKEN or PRIVATE_PUSH_TOKEN, and the new `/admin/metrics` accepts PUSH_TOKEN (as requested).** Commit 4e6df76 moved operator routes to ADMIN_TOKEN because PUSH_TOKEN is shared with n8n. Both routes are read-only aggregates with no ids, so the risk is low, but the n8n workflow can read them. Consider moving both to ADMIN_TOKEN.
3. **The screen counter is spoofable by any real Telegram user.** `/api/metric` requires valid initData but is not rate-limited per user (it cannot be, since we do not store who sent it). Counts are clamped to 50 per screen per request, so one user can still inflate numbers. Fine for directional product data, not for anything billed or audited.
4. **Metric counts are lost if the client never flushes.** Counts are buffered up to 60 s and flushed on hide/pagehide. A killed WebView can drop the last batch. Acceptable for aggregate counts; flagged so nobody treats the numbers as exact.
5. **Migration 0004 is not applied anywhere.** The Worker tolerates the missing table (writes are a no-op, reads return empty), but no data is collected until `npx wrangler d1 migrations apply ks-school-users --remote` is run.
6. **Locales:** only en, ru and uz exist in the repo (no `ko`). The check script hard-codes those three.
7. **`public/app.js` is a 2.4k-line file with long single-line templates.** The picker and home changes were done in place; a split into modules would make the render code reviewable.
8. **Sync steps are an approximation.** The server only reports `requested`, `running` and `eclass_loading`; "logging in -> courses -> e-class" is mapped onto those. There is no real per-step progress, and a first sync that finishes inside one request will jump straight to done.
9. **The first-login steps (`#lgSteps`: Connecting / Signing in / Loading / Done) are timer-driven, not real progress** (450 ms and 1200 ms timeouts). Not touched in this round.
10. **`/api/university` and `/api/university/notify` have no rate limit.** Every notify is a D1 write. Low volume today.
