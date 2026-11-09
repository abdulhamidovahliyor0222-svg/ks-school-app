-- ks-school-app multi-user schema (D1). Written for review; NOT applied anywhere remote.
-- Apply only after Ali's approval:  npx wrangler d1 migrations apply ks-school-users --remote
CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,                 -- Telegram user id (verified from initData, digits only)
  sid_hash TEXT,                        -- HMAC of the student ID (never the raw ID)
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  prefs TEXT,                           -- JSON {paused, alerts} copy for notification fan-out
  eclass_until INTEGER,                 -- ms epoch the saved e-class session is assumed valid until (NULL = not connected)
  alive_at INTEGER                      -- last successful e-class keep-alive (ms epoch)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_sid ON users(sid_hash) WHERE sid_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_alive ON users(eclass_until, alive_at);

-- per-user key/value rows; every query is scoped by uid
CREATE TABLE IF NOT EXISTS user_kv (
  uid TEXT NOT NULL,
  k TEXT NOT NULL,
  v TEXT NOT NULL,
  exp INTEGER,                          -- ms epoch; NULL = no expiry
  PRIMARY KEY (uid, k)
);
CREATE INDEX IF NOT EXISTS user_kv_exp ON user_kv(exp) WHERE exp IS NOT NULL;

-- portal sign-in guard per student ID (blocks lockout attacks across Telegram accounts)
CREATE TABLE IF NOT EXISTS login_guard (
  sid_hash TEXT PRIMARY KEY,
  fails INTEGER NOT NULL DEFAULT 0,
  until INTEGER NOT NULL DEFAULT 0,
  hard INTEGER NOT NULL DEFAULT 0,   -- 3-strike stop: no more portal tries for this student ID until reset
  updated_at INTEGER NOT NULL
);

-- queued Telegram notifications (public board news fan-out), drained by cron in small batches
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS outbox_uid ON outbox(uid);

-- Korean -> English translation cache (shared; contains only course/notice text, no credentials)
CREATE TABLE IF NOT EXISTS tr_cache (
  h TEXT PRIMARY KEY,
  en TEXT NOT NULL,
  src TEXT,                             -- 'exaone' | 'workers-ai' | 'dict'
  created_at INTEGER NOT NULL
);
