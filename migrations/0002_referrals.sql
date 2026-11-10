-- Referral / invite-friends tracking. Stores only Telegram user ids and opaque codes —
-- never portal credentials, names, or student IDs of referred users.
CREATE TABLE IF NOT EXISTS referrals (
  code TEXT PRIMARY KEY,             -- 8-char public code (the link uses ref_<code>)
  uid TEXT NOT NULL UNIQUE,          -- inviter Telegram user id
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS referrals_uid ON referrals(uid);

CREATE TABLE IF NOT EXISTS referral_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,                -- inviter's code at the time of the join
  referred_uid TEXT NOT NULL UNIQUE, -- referred Telegram user id (a user can only be referred once)
  joined_at INTEGER NOT NULL,        -- first /start or mini-app claim
  signed_in_at INTEGER               -- set when they complete portal sign-in; NULL until then
);
CREATE INDEX IF NOT EXISTS referral_events_code ON referral_events(code);
