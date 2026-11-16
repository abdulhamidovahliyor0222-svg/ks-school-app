// Anonymous screen counter: batching, validation, aggregation, privacy (no ids), and PUSH_TOKEN-only reads.
// Offline only: Telegram is mocked. No real credentials.
import w, { CONSENT_VERSION } from './worker.js';
import { UNIVERSITIES, REGION_ORDER, getUniversity, isUniversityReady, universitiesPublic } from './universities.js';
import { makeD1, makeKV } from './d1mock.mjs';
import { t } from './i18n.js';
import crypto from 'node:crypto';

const BOT = '123:TESTTOKEN';
const CRED_KEY = Buffer.from('k'.repeat(32)).toString('base64');
const A = '6001', B = '6002', C = '6003';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const env = {
  DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'session-secret-uni', SID_HASH_KEY: 'sid-hash-key-uni', PW_FP_KEY: 'pw-fp-key-for-unis', CRED_KEY,
  PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), TG_WEBHOOK_SECRET: 'tgsecret',
  OWNER_UID: '42', APP_ORIGIN: 'https://x.dev',
  ASSETS: { fetch: () => new Response('asset') },
};

const mock = { notif: [] };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url.includes('api.telegram.org')) {
    let body = {};
    const raw = opt.body;
    if (typeof raw === 'string') { try { body = JSON.parse(raw || '{}'); } catch { body = { _unparsed: true }; } }
    else if (raw && typeof raw.get === 'function') { body = { _form: true }; }
    else if (raw && typeof raw === 'object') { body = raw; }
    mock.notif.push(body);
    return J({ ok: true, result: { file_id: 'file-test', is_animated: false } });
  }
  return new Response('', { status: 404 });
};

function mkInit(uid, age = 0, extra = {}) {
  const user = { id: Number(uid), first_name: 'Student', ...extra };
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'q1', user: JSON.stringify(user) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  return p.toString();
}
const call = async (path, { m = 'GET', uid = A, token, init, b, h = {} } = {}) => {
  const headers = { ...h };
  if (init !== null) headers['x-init-data'] = init || mkInit(uid);
  if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return [r.status, await r.json().catch(() => null)];
};
const consent = uid => call('/api/consent', { m: 'POST', uid, b: { accept: true, version: CONSENT_VERSION } });


import { kstDay, sanitizeCounts, recordCounts, readCounts } from './metrics.js';
const AUTH = { authorization: 'Bearer ' + env.PUSH_TOKEN };

{
  ok(kstDay(Date.parse('2026-11-15T14:59:59Z')) === '2026-11-15' && kstDay(Date.parse('2026-11-15T15:00:00Z')) === '2026-11-16', 'day key rolls over at midnight KST');
  const c = sanitizeCounts({ counts: { home: 3, picker_view: 1, evil: 9, login: -2, consent: 'x', perf: 9999, more: 1.9 } });
  ok(c.home === 3 && c.picker_view === 1 && c.perf === 5 && c.more === 1 && !('evil' in c) && !('login' in c) && !('consent' in c), 'unknown screens, bad numbers dropped; counts clamped to 5 per screen');
  ok(Object.keys(sanitizeCounts(null)).length === 0 && Object.keys(sanitizeCounts({ counts: 'x' })).length === 0, 'garbage bodies sanitize to nothing');
}

{
  // One flush = ONE D1 batch (not one write per event, no reads on the write path).
  const real = env.DB; let batches = 0, prepares = 0, reads = 0;
  env.DB = { prepare: sql => { prepares++; if (/^\s*select/i.test(sql)) reads++; return real.prepare(sql); }, batch: async l => { batches++; return real.batch(l); } };
  const [st, r] = await call('/api/metric', { m: 'POST', uid: A, b: { counts: { picker_view: 2, picker_pick: 1, home: 5 } } });
  ok(st === 200 && r.recorded === 3, 'metric flush accepted');
  ok(batches === 1 && reads === 0, 'one batched write and zero D1 reads per flush (batches=' + batches + ', reads=' + reads + ')');
  await call('/api/metric', { m: 'POST', uid: B, b: { counts: { picker_view: 1, home: 1, ghost: 4 } } });
  const [e1, r1] = await call('/api/metric', { m: 'POST', uid: B, b: { counts: {} } });
  ok(e1 === 200 && r1.recorded === 0 && batches === 2, 'empty flush does not touch D1');
  env.DB = real;
}

{
  const [st, r] = await call('/admin/metrics', { h: AUTH, init: null });
  const day = kstDay();
  ok(st === 200 && r.byDay[day] && r.byDay[day].picker_view === 3 && r.byDay[day].picker_pick === 1 && r.byDay[day].home === 6, 'counts aggregate per day and screen across users');
  ok(r.totals.picker_view === 3 && r.picker.views === 3 && r.picker.picks === 1 && r.picker.pickRate === 0.333, 'picker views vs picks summary (rate ' + (r.picker && r.picker.pickRate) + ')');
  ok(!('ghost' in r.totals), 'unknown screen names are never stored');
  const raw = JSON.stringify(r);
  ok(!raw.includes(A) && !raw.includes(B), 'metrics output contains no Telegram user ids');
  const cols = env.DB.raw.prepare("PRAGMA table_info(screen_counts)").all().map(c => c.name).sort().join(',');
  ok(cols === 'day,n,screen', 'table has only day, screen, n (columns: ' + cols + ')');
  const dump = JSON.stringify(env.DB.raw.prepare('SELECT * FROM screen_counts').all());
  ok(!dump.includes(A) && !dump.includes(B), 'no user id anywhere in stored rows');
}

{
  const [a] = await call('/admin/metrics', { init: null });
  const [b] = await call('/admin/metrics', { h: { authorization: 'Bearer wrong' }, init: null });
  const [c] = await call('/admin/metrics', { h: { authorization: 'Bearer ' + env.PRIVATE_PUSH_TOKEN }, init: null });
  ok(a === 401 && b === 401 && c === 401, 'reads need PUSH_TOKEN (no token / wrong token / other token => 401)');
  const noTok = { ...env, PUSH_TOKEN: undefined };
  const rr = await w.fetch(new Request('https://x.dev/admin/metrics', { headers: { authorization: 'Bearer undefined' } }), noTok, { waitUntil() { } });
  ok(rr.status === 401, 'unset PUSH_TOKEN fails closed');
  const [d] = await call('/api/metric', { m: 'POST', init: null, b: { counts: { home: 1 } } });
  ok(d === 403, 'metric writes need valid Telegram initData (anti-spam gate)');
  const [g, gb] = await call('/admin/metrics', { m: 'POST', h: AUTH, init: null });
  ok(!(gb && gb.totals), 'metrics read is GET-only (POST falls through to assets, returns no counts)');
}

{
  // Missing table (migration not applied yet) must not break the app.
  const bare = { ...env, DB: { prepare: () => ({ bind: () => ({ all: async () => { throw new Error('no such table: screen_counts'); } }) }), batch: async () => { throw new Error('no such table: screen_counts'); } } };
  ok((await recordCounts(bare, { counts: { home: 1 } })).recorded === 0, 'recording before the migration is applied is a quiet no-op');
  ok((await readCounts(bare)).totals && Object.keys((await readCounts(bare)).totals).length === 0, 'reading before the migration returns empty counts');
  const old = await readCounts(env, 7, Date.now() + 40 * 864e5);
  ok(Object.keys(old.byDay).length === 0, 'the day window excludes old rows');
}

console.log(process.exitCode ? 'FAILED' : 'OK');
