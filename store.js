// Per-user storage. Every read/write is scoped to ONE verified Telegram user id; there is no API to reach another user's rows.
// Backend: D1 (env.DB, production) or KV with a "u:<uid>:" prefix (fallback / unit tests). Same interface as a KV namespace.
import { seal, openBox } from './vault.js';
const UID_RE = /^[1-9]\d{0,19}$/;
// Rows holding credentials, live session cookies or grades are sealed with AES-GCM (vault.js) before they reach storage.
export const SEALED = new Set(['cred', 'eclass:jar', 'portal:jar', 'eclass:pending', 'eclass:flow', 'items:portal']);
// In-progress locks must always carry a future exp; a killed isolate used to leave a no-TTL row that never expired.
export const LOCK_KEYS = new Set(['login:busy', 'eclass:flowlock']);
function rowIsLive(k, exp, now = Date.now()) {
  const e = exp != null && exp !== '' ? Number(exp) : 0;
  if (LOCK_KEYS.has(k)) return e > now;
  return !e || e > now;
}
export const validUid = uid => UID_RE.test(String(uid));
const maskUid = uid => '…' + String(uid).slice(-3);
const TOUCH_EVERY_MS = 3600e3; // last_seen_at is refreshed at most once an hour

export class UserStore {
  constructor(env, uid) {
    if (!validUid(uid)) throw new Error('invalid user id');
    this.uid = String(uid); this.env = env; this.db = env.DB || null; this.kv = env.KV; this.cache = new Map(); this.q = 0;
    this.broken = new Set(); // sealed rows that could not be opened (e.g. after a key change); surfaced, never silent
  }
  pk(k) { return 'u:' + this.uid + ':' + k; }
  async get(k, type) {
    let raw;
    if (this.cache.has(k)) raw = this.cache.get(k);
    else {
      if (this.db) {
        this.q++;
        const r = await this.db.prepare('SELECT v, exp FROM user_kv WHERE uid = ?1 AND k = ?2').bind(this.uid, k).first();
        const live = r && rowIsLive(k, r.exp);
        raw = live ? r.v : null;
        if (r && !live) { try { this.q++; await this.db.prepare('DELETE FROM user_kv WHERE uid = ?1 AND k = ?2').bind(this.uid, k).run(); } catch {} }
      }
      else raw = await this.kv.get(this.pk(k));
      if (raw != null && SEALED.has(k)) raw = await this.unseal(k, raw);
      this.cache.set(k, raw);
    }
    if (raw == null) return null;
    if (type === 'json') { try { return JSON.parse(raw); } catch { return null; } }
    return raw;
  }
  // Reads several keys in ONE query and puts them in this.cache exactly as get() would (expiry check, unseal, null for
  // missing). Best-effort: on any error the cache is left untouched, so later get() calls still work normally.
  async prefetch(keys) {
    if (!this.db) return;
    const want = [...new Set((keys || []).filter(k => typeof k === 'string' && !this.cache.has(k)))];
    if (!want.length) return;
    try {
      this.q++;
      const ph = want.map((_, i) => '?' + (i + 2)).join(', ');
      const r = await this.db.prepare('SELECT k, v, exp FROM user_kv WHERE uid = ?1 AND k IN (' + ph + ')').bind(this.uid, ...want).all();
      const found = new Map(); for (const x of (r && r.results) || []) found.set(x.k, x);
      const out = new Map();
      for (const k of want) {
        const row = found.get(k);
        const live = row && rowIsLive(k, row.exp);
        let raw = live ? row.v : null;
        if (row && !live) { try { this.q++; await this.db.prepare('DELETE FROM user_kv WHERE uid = ?1 AND k = ?2').bind(this.uid, k).run(); } catch {} }
        if (raw != null && SEALED.has(k)) raw = await this.unseal(k, raw);
        out.set(k, raw == null ? null : raw);
      }
      for (const [k, v] of out) this.cache.set(k, v);
    } catch { /* leave the cache as it was */ }
  }
  // Opens one sealed row. A decrypt failure is logged (non-secret: key name, row name, masked uid) and the row is
  // reported through this.broken so the API can ask for the password again instead of pretending nothing is saved.
  async unseal(k, raw) {
    let box = null; try { box = JSON.parse(raw); } catch { }
    if (!box || typeof box !== 'object' || !box.ct) return raw; // row written before sealing: readable, sealed on the next put
    const o = await openBox(this.env, this.uid, box);
    if (!o.ok) {
      this.broken.add(k);
      console.warn('[vault] cannot open a sealed row:', { key: k, user: maskUid(this.uid), keyId: String(box.kid || 'v1').slice(0, 8), reason: o.reason });
      return null;
    }
    this.broken.delete(k);
    const s = o.value && o.value.s != null ? o.value.s : null;
    if (s != null && o.rotated) { try { await this.write(k, s, 0); } catch { } } // re-seal with the current key
    return s;
  }
  async write(k, s, ttl) {
    let out = s;
    if (SEALED.has(k)) out = JSON.stringify(await seal(this.env, this.uid, { s }));
    if (this.db) { this.q++; await this.db.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(uid, k) DO UPDATE SET v = excluded.v, exp = excluded.exp').bind(this.uid, k, out, ttl ? Date.now() + ttl * 1000 : null).run(); }
    else await this.kv.put(this.pk(k), out, ttl ? { expirationTtl: ttl } : undefined);
  }
  async put(k, v, opts = {}) {
    const s = typeof v === 'string' ? v : JSON.stringify(v); this.broken.delete(k);
    const ttl = opts.expirationTtl ? Math.max(60, +opts.expirationTtl) : 0;
    // A value the store already read in this request is not rewritten: /api/me, /api/feed and prefs
    // handlers used to re-save identical rows on every app open. Rows with a TTL still write (the TTL is data).
    if (!ttl && this.cache.has(k) && this.cache.get(k) === s) return;
    // Cache only AFTER the write: if D1 throws, the row is not saved, and a later identical put in the same
    // request must not be skipped as "already cached" (that used to silently lose the write).
    await this.write(k, s, ttl);
    this.cache.set(k, s);
  }
  // Counted daily budget (AI uses): increment and cap in ONE statement, so two requests in flight cannot both
  // pass the cap. Returns { ok, n } with the value the counter holds afterwards (never above the cap).
  async incr(k, cap, ttlSec) {
    if (this.db) {
      this.q++;
      const r = await this.db.prepare("INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, '1', ?3) ON CONFLICT(uid, k) DO UPDATE SET v = CAST(user_kv.v AS INTEGER) + 1, exp = ?3 WHERE CAST(user_kv.v AS INTEGER) < ?4").bind(this.uid, k, ttlSec ? Date.now() + ttlSec * 1000 : null, cap).run();
      const ok = !!(r && r.meta && r.meta.changes);
      this.q++;
      const row = await this.db.prepare('SELECT v FROM user_kv WHERE uid = ?1 AND k = ?2').bind(this.uid, k).first();
      const n = row ? Math.min(cap, Number(row.v) || 0) : 0;
      this.cache.set(k, row ? String(n) : null);
      return { ok: ok && n > 0, n };
    }
    const cur = Number(this.cache.has(k) ? this.cache.get(k) : await this.kv.get(this.pk(k))) || 0;
    if (cur >= cap) { this.cache.set(k, String(cur)); return { ok: false, n: cur }; }
    const n = cur + 1;
    await this.kv.put(this.pk(k), String(n), ttlSec ? { expirationTtl: ttlSec } : undefined);
    this.cache.set(k, String(n));
    return { ok: true, n };
  }
  async delete(k) {
    this.cache.set(k, null); this.broken.delete(k);
    if (this.db) { this.q++; await this.db.prepare('DELETE FROM user_kv WHERE uid = ?1 AND k = ?2').bind(this.uid, k).run(); }
    else await this.kv.delete(this.pk(k));
  }
  async keys() {
    if (this.db) { const r = await this.db.prepare('SELECT k FROM user_kv WHERE uid = ?1').bind(this.uid).all(); return (r.results || []).map(x => x.k); }
    const out = []; let cursor; do { const r = await this.kv.list({ prefix: this.pk(''), cursor }); out.push(...r.keys.map(x => x.name.slice(this.pk('').length))); cursor = r.list_complete ? null : r.cursor; } while (cursor); return out;
  }
  // wipes every row of this user (account deletion / inactivity retention)
  async wipe() {
    this.cache.clear(); this.broken.clear();
    if (this.db) {
      await this.db.batch([
        this.db.prepare('DELETE FROM user_kv WHERE uid = ?1').bind(this.uid),
        this.db.prepare('DELETE FROM outbox WHERE uid = ?1').bind(this.uid),
        this.db.prepare('DELETE FROM users WHERE uid = ?1').bind(this.uid),
      ]); return;
    }
    for (const k of await this.keys()) await this.kv.delete(this.pk(k));
    await this.kv.delete('user:' + this.uid);
  }
}

// ---- users index (fan-out, keep-alive scheduling, student-id binding) ----
export async function touchUser(env, uid, patch = {}) {
  const now = Date.now();
  if (env.DB) {
    // last_seen_at only moves once an hour; the row itself is still created on first use
    await env.DB.prepare('INSERT INTO users (uid, created_at, last_seen_at) VALUES (?1, ?2, ?2) ON CONFLICT(uid) DO UPDATE SET last_seen_at = ?2 WHERE users.last_seen_at IS NULL OR users.last_seen_at < ?3').bind(String(uid), now, now - TOUCH_EVERY_MS).run();
    const cols = Object.keys(patch).filter(c => ['sid_hash', 'prefs', 'eclass_until', 'alive_at', 'university_id', 'lang'].includes(c));
    if (cols.length) await env.DB.prepare('UPDATE users SET ' + cols.map((c, i) => c + ' = ?' + (i + 2)).join(', ') + ' WHERE uid = ?1').bind(String(uid), ...cols.map(c => patch[c] == null ? null : typeof patch[c] === 'object' ? JSON.stringify(patch[c]) : patch[c])).run();
    return;
  }
  const cur = (await env.KV.get('user:' + uid, 'json')) || { uid: String(uid), created_at: now };
  const fresh = !cur.last_seen_at || now - cur.last_seen_at >= TOUCH_EVERY_MS;
  await env.KV.put('user:' + uid, JSON.stringify({ ...cur, ...(fresh ? { last_seen_at: now } : {}), ...patch }));
}
export async function getUser(env, uid) {
  if (env.DB) return env.DB.prepare('SELECT * FROM users WHERE uid = ?1').bind(String(uid)).first();
  return env.KV.get('user:' + uid, 'json');
}
export async function uidForSid(env, sidHash) {
  if (env.DB) { const r = await env.DB.prepare('SELECT uid FROM users WHERE sid_hash = ?1').bind(sidHash).first(); return r ? r.uid : null; }
  return env.KV.get('sid:' + sidHash);
}
export async function bindSid(env, uid, sidHash) {
  if (env.DB) { await env.DB.prepare('UPDATE users SET sid_hash = NULL WHERE sid_hash = ?1 AND uid != ?2').bind(sidHash, String(uid)).run(); return touchUser(env, uid, { sid_hash: sidHash }); }
  await env.KV.put('sid:' + sidHash, String(uid)); return touchUser(env, uid, { sid_hash: sidHash });
}
export async function unbindSid(env, sidHash, uid) {
  if (!sidHash) return;
  if (env.DB) return env.DB.prepare('UPDATE users SET sid_hash = NULL WHERE sid_hash = ?1 AND uid = ?2').bind(sidHash, String(uid)).run();
  if ((await env.KV.get('sid:' + sidHash)) === String(uid)) await env.KV.delete('sid:' + sidHash);
}
export async function listUsers(env, { eclassDue, limit = 10, olderThan } = {}) {
  if (env.DB) {
    if (eclassDue) return ((await env.DB.prepare('SELECT uid FROM users WHERE eclass_until > ?1 AND (alive_at IS NULL OR alive_at < ?2) ORDER BY alive_at ASC LIMIT ?3').bind(Date.now(), olderThan, limit).all()).results || []).map(r => r.uid);
    return ((await env.DB.prepare('SELECT uid FROM users LIMIT ?1').bind(limit).all()).results || []).map(r => r.uid);
  }
  const r = await env.KV.list({ prefix: 'user:' }); const out = [];
  for (const k of r.keys) { const u = await env.KV.get(k.name, 'json'); if (!u) continue; if (eclassDue && !(u.eclass_until > Date.now() && (!u.alive_at || u.alive_at < olderThan))) continue; out.push(u.uid); if (out.length >= limit) break; }
  return out;
}
// Users who have not opened the app for a long time: the daily cron wipes them (retention policy, not a request).
export async function listInactiveUsers(env, before, limit = 5) {
  if (env.DB) return ((await env.DB.prepare('SELECT uid FROM users WHERE COALESCE(last_seen_at, created_at) < ?1 ORDER BY COALESCE(last_seen_at, created_at) ASC LIMIT ?2').bind(before, limit).all()).results || []).map(r => r.uid);
  const r = await env.KV.list({ prefix: 'user:' }); const out = [];
  for (const k of r.keys) { const u = await env.KV.get(k.name, 'json'); if (u && (u.last_seen_at || u.created_at || 0) < before) { out.push(u.uid); if (out.length >= limit) break; } }
  return out;
}

// ---- per-student-ID login guard (global, survives Telegram account switches) ----
// `hard` means the three-strike stop is in force: no portal request for this student ID until a successful sign-in
// elsewhere clears it or the owner resets it by hand.
export async function getGuard(env, sidHash) {
  if (env.DB) return (await env.DB.prepare('SELECT fails, until, hard FROM login_guard WHERE sid_hash = ?1').bind(sidHash).first()) || { fails: 0, until: 0, hard: 0 };
  return (await env.KV.get('guard:' + sidHash, 'json')) || { fails: 0, until: 0, hard: 0 };
}
export async function setGuard(env, sidHash, g) {
  if (env.DB) { if (!g) return env.DB.prepare('DELETE FROM login_guard WHERE sid_hash = ?1').bind(sidHash).run(); return env.DB.prepare('INSERT INTO login_guard (sid_hash, fails, until, hard, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(sid_hash) DO UPDATE SET fails = ?2, until = ?3, hard = ?4, updated_at = ?5').bind(sidHash, g.fails || 0, g.until || 0, g.hard ? 1 : 0, Date.now()).run(); }
  if (!g) return env.KV.delete('guard:' + sidHash); return env.KV.put('guard:' + sidHash, JSON.stringify(g), { expirationTtl: 7 * 86400 });
}

// ---- outbox (public news fan-out) ----
export async function enqueueAll(env, payload) {
  if (!env.DB) return 0;
  const r = await env.DB.prepare('INSERT INTO outbox (uid, payload, created_at) SELECT uid, ?1, ?2 FROM users WHERE sid_hash IS NOT NULL').bind(JSON.stringify(payload), Date.now()).run();
  return (r.meta && r.meta.changes) || 0;
}
// Rows are only claimed here; they stay in the table until the sender reports success (dropOutbox).
export async function takeOutbox(env, limit = 25) {
  if (!env.DB) return [];
  return ((await env.DB.prepare('SELECT o.id, o.uid, o.payload, u.prefs FROM outbox o JOIN users u ON u.uid = o.uid ORDER BY o.id LIMIT ?1').bind(limit).all()).results) || [];
}
export async function dropOutbox(env, ids) {
  if (!env.DB || !ids.length) return;
  await env.DB.prepare('DELETE FROM outbox WHERE id IN (' + ids.map(() => '?').join(',') + ')').bind(...ids).run();
}
export async function purgeExpired(env) {
  if (!env.DB) return;
  const now = Date.now();
  await env.DB.prepare('DELETE FROM user_kv WHERE exp IS NOT NULL AND exp < ?1').bind(now).run();
  // Old portal-rate minutes carry no information once the window has passed.
  await env.DB.prepare('DELETE FROM portal_rate WHERE minute < ?1').bind(Math.floor(now / 60000) - 10).run();
}

// ---- app-wide cap on outgoing portal sign-in attempts (no single student can hammer the portal) ----
export const PORTAL_RATE_MAX = 20;
let slotWarned = false;
// FAIL OPEN: the cap is a courtesy limit, never a lock on students' accounts. If the portal_rate table is missing
// (migration 0006 not applied yet) or D1 is unhealthy, log once and let the sign-in attempt through.
export async function takePortalSlot(env, now = Date.now()) {
  if (!env.DB) return { ok: true }; // KV fallback has no shared minute counter; D1 is production
  const minute = Math.floor(now / 60000);
  try {
    // The WHERE on DO UPDATE leaves n at the cap and reports changes = 0, so the caller knows it was refused.
    const r = await env.DB.prepare('INSERT INTO portal_rate (minute, n) VALUES (?1, 1) ON CONFLICT(minute) DO UPDATE SET n = n + 1 WHERE portal_rate.n < ?2').bind(minute, PORTAL_RATE_MAX).run();
    const ok = !!(r && r.meta && r.meta.changes);
    return ok ? { ok: true } : { ok: false, retryAfter: Math.max(1, 60 - Math.floor((now % 60000) / 1000)) };
  } catch (e) {
    if (!slotWarned) { slotWarned = true; console.warn('[portal] rate table unavailable; allowing sign-in attempts:', String(e && e.message || e).slice(0, 120)); }
    return { ok: true, degraded: true };
  }
}
// Removes this user's translated private strings from the shared translation cache (called before a wipe).
export async function purgeTrHashes(env, hashes) {
  const list = [...new Set(hashes)].filter(h => /^[0-9a-f]{40}$/.test(h));
  for (let i = 0; i < list.length; i += 50) {
    const part = list.slice(i, i + 50);
    if (env.DB) await env.DB.prepare('DELETE FROM tr_cache WHERE h IN (' + part.map(() => '?').join(',') + ')').bind(...part).run();
    else for (const h of part) await env.KV.delete('tr2:' + h);
  }
}
// users with an unfinished e-class loading flow (cron continues one step for them); returns ids only
export async function listFlowUsers(env, limit = 1) {
  if (!env.DB) return [];
  return ((await env.DB.prepare("SELECT uid FROM user_kv WHERE k = 'eclass:flow' AND (exp IS NULL OR exp > ?1) LIMIT ?2").bind(Date.now(), limit).all()).results || []).map(r => r.uid);
}
