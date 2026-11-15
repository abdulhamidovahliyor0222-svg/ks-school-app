-- Anonymous per-day screen counters. One row per (KST day, screen). No user id, no session id, no personal data.
-- Written in one batched upsert per client flush; read only by the PUSH_TOKEN-protected GET /admin/metrics.
CREATE TABLE IF NOT EXISTS screen_counts (
  day TEXT NOT NULL,
  screen TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, screen)
);
