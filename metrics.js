// Tiny anonymous screen-view counter. Aggregated per KST day and per screen name; never stores who viewed.
// Writes: one D1 batch per client flush (the client buffers and flushes at most once per minute / on hide).
// Reads: only the operator endpoint, one indexed range query.
export const SCREENS = [
  'picker_view', 'picker_pick', 'picker_other', 'picker_waitlist', 'picker_search',
  'consent', 'login', 'connect', 'sync_progress',
  'home', 'timetable', 'perf', 'updates', 'more', 'deadlines', 'calendar', 'attendance', 'sync', 'settings', 'invite', 'assignments', 'contacts', 'ai',
];
const OK = new Set(SCREENS);
const MAX_PER_SCREEN = 5, MAX_KEYS = 8; // per call: at most 8 whitelisted screens, each counted at most 5 times
// Per-user flood guard: at most RATE_MAX calls per RATE_WINDOW_MS. In-memory per isolate (no KV/D1 writes on the hot path).
export const RATE_MAX = 60, RATE_WINDOW_MS = 10 * 60e3;
const hits = new Map();
export function metricAllowed(uid, now = Date.now()) {
  const k = String(uid); let h = hits.get(k);
  if (!h || now - h.start >= RATE_WINDOW_MS) { h = { start: now, n: 0 }; hits.set(k, h); }
  if (hits.size > 5000) for (const [u, x] of hits) if (now - x.start >= RATE_WINDOW_MS) hits.delete(u);
  return ++h.n <= RATE_MAX;
}
export const _resetMetricRate = () => hits.clear();

export const kstDay = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);

// Accepts { counts: { screen: n } }. Unknown screens are dropped, counts clamped. Returns the sanitized map.
export function sanitizeCounts(body) {
  const out = {}; const src = body && typeof body.counts === 'object' && body.counts ? body.counts : {};
  let keys = 0;
  for (const k of Object.keys(src)) {
    if (!OK.has(k) || keys >= MAX_KEYS) continue;
    const n = Math.floor(Number(src[k]));
    if (!(n >= 1)) continue;
    out[k] = Math.min(n, MAX_PER_SCREEN); keys++;
  }
  return out;
}

export async function recordCounts(env, body, now = Date.now()) {
  const counts = sanitizeCounts(body); const names = Object.keys(counts);
  if (!names.length || !env.DB) return { ok: true, recorded: 0 };
  const day = kstDay(now);
  const sql = 'INSERT INTO screen_counts (day, screen, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, screen) DO UPDATE SET n = n + excluded.n';
  try { await env.DB.batch(names.map(s => env.DB.prepare(sql).bind(day, s, counts[s]))); }
  catch (e) { if (/no such table/i.test(String(e && e.message))) return { ok: true, recorded: 0 }; throw e; }
  return { ok: true, recorded: names.length };
}

export async function readCounts(env, days = 14, now = Date.now()) {
  const d = Math.max(1, Math.min(90, Math.floor(Number(days)) || 14));
  const since = kstDay(now - (d - 1) * 864e5);
  const byDay = {};
  if (env.DB) {
    try {
      const r = await env.DB.prepare('SELECT day, screen, n FROM screen_counts WHERE day >= ?1 ORDER BY day').bind(since).all();
      for (const row of r.results || []) (byDay[row.day] = byDay[row.day] || {})[row.screen] = Number(row.n) || 0;
    } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  }
  const totals = {};
  for (const day of Object.values(byDay)) for (const [s, n] of Object.entries(day)) totals[s] = (totals[s] || 0) + n;
  const pv = totals.picker_view || 0, pp = totals.picker_pick || 0;
  return { days: d, since, byDay, totals, picker: { views: pv, picks: pp, pickRate: pv ? Math.round(pp / pv * 1000) / 1000 : null } };
}
