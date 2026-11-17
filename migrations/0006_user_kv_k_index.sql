-- Audit fixes: cover lookups on user_kv that filter by k without uid (the cron flow scan), and the
-- app-wide outgoing portal sign-in cap. Written for review; NOT applied anywhere remote.
-- The index also serves the existing expired-row purge through its k prefix only when k is known,
-- so the partial user_kv_exp index stays in place for that.
CREATE INDEX IF NOT EXISTS user_kv_k_exp ON user_kv(k, exp);

-- At most 20 outgoing portal sign-in attempts per minute across all users. One row per minute,
-- incremented with an UPSERT; old rows are removed by the existing expired-row purge.
CREATE TABLE IF NOT EXISTS portal_rate (
  minute INTEGER PRIMARY KEY,           -- Unix minute (ms epoch / 60000)
  n INTEGER NOT NULL DEFAULT 0
);
