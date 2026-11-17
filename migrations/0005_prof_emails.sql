-- Shared professor email directory. Staff addresses only; no student id, Telegram id or course list.
-- Apply before deploy:  npx wrangler d1 migrations apply ks-school-users --remote
CREATE TABLE IF NOT EXISTS prof_emails (
  university_id TEXT,
  name_key TEXT,
  email TEXT,
  source TEXT,
  first_seen INTEGER,
  last_seen INTEGER,
  seen_count INTEGER,
  PRIMARY KEY (university_id, name_key, email)
);
CREATE INDEX IF NOT EXISTS prof_emails_lookup ON prof_emails (university_id, name_key, last_seen DESC, seen_count DESC);
