-- University picker + waitlist. Apply only after listing remote migrations:
--   npx wrangler d1 migrations list ks-school-users --remote
--   npx wrangler d1 migrations apply ks-school-users --remote
-- university_id / lang are optional; existing users keep working (null = show the picker / default English).

ALTER TABLE users ADD COLUMN university_id TEXT;
ALTER TABLE users ADD COLUMN lang TEXT;

CREATE INDEX IF NOT EXISTS users_university ON users(university_id);

-- One row per (telegram user, school they asked to be notified about). No PII beyond the uid.
CREATE TABLE IF NOT EXISTS university_waitlist (
  uid TEXT NOT NULL,
  university_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, university_id)
);
CREATE INDEX IF NOT EXISTS university_waitlist_uni ON university_waitlist(university_id);
