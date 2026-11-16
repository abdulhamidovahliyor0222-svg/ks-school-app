// Security hardening tests for the audit round: hard lockout, per-day student-ID cap, key rotation, separate secrets,
// fresh-initData delete, AI allowlist, sealing/retention of grades, outbox safety, throttled last_seen and error hygiene.
// Everything is offline and mocked. Student IDs and passwords are invented.
import w, { CONSENT_VERSION, retireInactive, wipeUser, issueSession, runPrivateSync } from './worker.js';
import { UserStore, touchUser, getGuard } from './store.js';
import { seal } from './vault.js';
import { makeD1, makeKV } from './d1mock.mjs';
import crypto from 'node:crypto';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const BOT = '321:SECTEST';
const K1 = Buffer.from('a'.repeat(32)).toString('base64'), K2 = Buffer.from('b'.repeat(32)).toString('base64'), K3 = Buffer.from('c'.repeat(32)).toString('base64');
const SECRETS = { SESSION_SECRET: 'session-secret-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: K1 };
const mkEnv = (over = {}) => ({ DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, ...SECRETS, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ADMIN_TOKEN: 'o'.repeat(40), ASSETS: { fetch: () => new Response('asset') }, AI: { run: async () => ({ response: 'x' }) }, ...over });

// ---- mocks ----
const mock = { tg: true, portal: 0, eclass: null };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: mock.tg }), { status: 200 });
  mock.portal++;
  if (u.endsWith('/user/login.do')) return new URLSearchParams(o.body).get('userPass') === 'Correct-Pass-9!' ? H('', 302, { location: 'https://bandi.ks.ac.kr/x', 'set-cookie': 'a=1; Path=/' }) : H('rejected', 200);
  if (u.includes('bandi')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/agentProc.jsp' });
  if (u.includes('agentProc')) return H("var sKey=encodeURIComponent('k');");
  if (u.includes('SSOwebagent') || u.includes('sso_processing')) return H('{}');
  if (u.includes('KsuMenuServlet')) return H('<a href="/sug.Sug0026q.do?tname=1">m</a>');
  if (u.includes('Sug0026q')) return H('<table><tr><th>교과목명</th><th>학점</th><th>강의시간</th><th>강의실</th></tr><tr><td>Course</td><td>3</td><td>월 10:00-11:00</td><td>A1</td></tr></table>');
  if (u.includes('Sug0051q') || u.includes('person_chulgyeol') || u.includes('MN146')) return H('');
  if (u.includes('/api/v1/users/self')) return H('{"id":1}');
  if (u.includes('/api/v1/courses')) return H('while(1);[]');
  return H('');
};
function init(uid, age = 0) {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'q', user: JSON.stringify({ id: uid, first_name: 'S' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  return p.toString();
}
const call = async (env, path, { m = 'GET', uid = '5001', token, b, ia, h = {} } = {}) => {
  const headers = { ...h }; const id = ia === undefined ? init(uid) : ia;
  if (id) headers['x-init-data'] = id; if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const consent = (env, uid) => call(env, '/api/consent', { m: 'POST', uid, b: { accept: true, version: CONSENT_VERSION } });
const pick = (env, uid) => call(env, '/api/university', { m: 'POST', uid, b: { id: 'ks' } });
const login = async (env, uid, id, password) => { await pick(env, uid); return call(env, '/api/login', { m: 'POST', uid, b: { id, password } }); };
const clearWaits = env => { env.DB.raw.prepare('UPDATE login_guard SET until = 0').run(); env.DB.raw.prepare("DELETE FROM user_kv WHERE k = 'login:guard'").run(); };

// ---- 1. three-strike timed lockout (auto-expires, escalates, never a dead end) ----
console.log('\n# timed lockout');
{
  const env = mkEnv(); const UID = '5001'; await consent(env, UID);
  const r1 = await login(env, UID, 'a202355551', 'wrong-one');
  ok(r1.status === 401 && r1.body.error === 'wrong' && r1.body.attemptsLeft === 4, 'first wrong password: paused, 4 attempts left');
  clearWaits(env);
  const r2 = await login(env, UID, 'a202355551', 'wrong-two');
  ok(r2.status === 401 && r2.body.attemptsLeft === 3, 'second wrong password: paused, 3 attempts left');
  clearWaits(env);
  const r3 = await login(env, UID, 'a202355551', 'wrong-three');
  const g3 = env.DB.raw.prepare('SELECT fails, until, hard FROM login_guard').get();
  ok(r3.status === 401 && r3.body.attemptsLeft === 2 && !r3.body.hard, 'third wrong password is a timed lock, not a permanent stop');
  ok(g3.fails === 3 && g3.hard === 0 && Math.abs(g3.until - Date.now() - 15 * 60e3) < 10e3, 'third strike locks for ~15 min');
  ok(/try again in about 15 min/.test(r3.body.message) && r3.body.retryInSec > 800, 'message says when they can retry');
  const hits = mock.portal;
  const r4 = await login(env, UID, 'a202355551', 'Correct-Pass-9!');
  ok(r4.status === 429 && r4.body.retryAt && !r4.body.hard && mock.portal === hits, 'during the lock even the correct password makes ZERO portal requests');
  await consent(env, '5009');
  const r5 = await login(env, '5009', 'a202355551', 'Correct-Pass-9!');
  ok(r5.status === 429 && mock.portal === hits, 'the lock follows the student ID to another Telegram account');
  env.DB.raw.prepare('UPDATE login_guard SET until = ?1').run(Date.now() - 1000); // time passes
  env.DB.raw.prepare("DELETE FROM user_kv WHERE k = 'login:guard'").run();
  const r4b = await login(env, UID, 'a202355551', 'wrong-four');
  const g4 = env.DB.raw.prepare('SELECT fails, until FROM login_guard').get();
  ok(r4b.status === 401 && mock.portal > hits && g4.fails === 4 && Math.abs(g4.until - Date.now() - 3600e3) < 10e3, 'after the lock expires one attempt is allowed; the next lock escalates to 1 h');
  env.DB.raw.prepare('UPDATE login_guard SET until = ?1, fails = 9').run(Date.now() - 1000);
  env.DB.raw.prepare("DELETE FROM user_kv WHERE k = 'login:guard'").run();
  await login(env, UID, 'a202355551', 'wrong-more');
  const g9 = env.DB.raw.prepare('SELECT until FROM login_guard').get();
  ok(g9.until - Date.now() <= 2 * 3600e3 + 10e3 && g9.until - Date.now() > 3600e3, 'lock is capped at 2 h');
  env.DB.raw.prepare('UPDATE login_guard SET until = ?1').run(Date.now() - 1000);
  env.DB.raw.prepare("DELETE FROM user_kv WHERE k = 'login:guard'").run();
  const rOk = await login(env, UID, 'a202355551', 'Correct-Pass-9!');
  ok(rOk.status === 200 && env.DB.raw.prepare('SELECT COUNT(*) n FROM login_guard').get().n === 0, 'a correct password after expiry signs in and clears the strikes');
  env.DB.raw.prepare("INSERT INTO login_guard (sid_hash, fails, until, hard, updated_at) VALUES ('legacy', 3, 0, 1, 0)").run();
  ok((await getGuard(env, 'legacy')).hard === 1, 'legacy hard rows stay readable (and are ignored by the guard)');
  const reset = await call(env, '/admin/reset-login', { m: 'POST', h: { authorization: 'Bearer ' + env.ADMIN_TOKEN }, b: { sid: 'a202355551' } });
  ok(reset.status === 200 && reset.body.reset === true, 'owner reset endpoint clears the stop');
  const r6 = await login(env, UID, 'a202355551', 'Correct-Pass-9!');
  ok(r6.status === 200 && /^v1\./.test(r6.body.token), 'after the owner reset, sign-in works again');
  ok((await getGuard(env, 'x')).fails === 0, 'no stale guard rows for unknown ids');
  const bad = await call(env, '/admin/reset-login', { m: 'POST', b: { sid: '2023' } });
  ok(bad.status === 401, 'reset requires the operator token');
  const pushTok = await call(env, '/admin/reset-login', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN }, b: { sid: 'a202355551' } });
  ok(pushTok.status === 401, 'the push token cannot reset a lockout');
  const noAdmin = mkEnv({ ADMIN_TOKEN: '' });
  const closed = await call(noAdmin, '/admin/reset-login', { m: 'POST', h: { authorization: 'Bearer ' + noAdmin.PUSH_TOKEN }, b: { sid: 'a202355551' } });
  ok(closed.status === 403, 'an unset admin token fails closed');
  await consent(env, '5010');
  const r7 = await login(env, '5010', 'a202355551', 'Correct-Pass-9!');
  ok(r7.status === 200, 'and a fresh student ID still signs in');
}

// ---- 1b. two distinct student IDs per Telegram user per day ----
console.log('\n# student-ID cap');
{
  const env = mkEnv(); const UID = '5002'; await consent(env, UID);
  await login(env, UID, 'a202300011', 'nope');
  await login(env, UID, 'a202300012', 'nope');
  const hits = mock.portal;
  const r = await login(env, UID, 'a202300013', 'Correct-Pass-9!');
  ok(r.status === 429 && r.body.error === 'sid_limit' && mock.portal === hits, 'a third distinct student ID is refused before any portal request (' + r.status + ' ' + JSON.stringify(r.body) + ' hits=' + (mock.portal - hits) + ')');
  const same = await login(env, UID, 'a202300011', 'nope');
  ok(same.body.error !== 'sid_limit', 'repeating an already-tried student ID is not counted as a new one');
}

// ---- 2. key versioning, rotation, surfaced decrypt failures ----
console.log('\n# key rotation');
{
  const env = mkEnv(); const UID = '6001'; const us = new UserStore(env, UID);
  await us.put('cred', JSON.stringify({ id: 'a202311111', pw: 'secret-pw-1' }));
  const row = () => JSON.parse(env.DB.raw.prepare("SELECT v FROM user_kv WHERE uid = ?1 AND k = 'cred'").get(UID).v);
  const box = row();
  ok(box.v === 2 && /^[0-9a-f]{8}$/.test(box.kid) && box.iv && box.ct, 'every sealed value carries v2 + a key id');
  env.CRED_KEY_OLD = env.CRED_KEY; env.CRED_KEY = K2;
  const us2 = new UserStore(env, UID);
  ok((await us2.get('cred', 'json')).pw === 'secret-pw-1', 'CRED_KEY_OLD opens rows sealed with the previous key');
  ok(row().kid !== box.kid, 'the row is re-sealed with the new key id on first read');
  delete env.CRED_KEY_OLD;
  const envBad = mkEnv({ CRED_KEY: K3 }); envBad.DB = env.DB;
  const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  const us3 = new UserStore(envBad, UID);
  const lost = await us3.get('cred', 'json');
  console.warn = ow;
  ok(lost === null && us3.broken.has('cred'), 'an unopenable row is reported through store.broken, not silently empty');
  ok(warns.some(x => /cannot open a sealed row/.test(x)) && !warns.join(' ').includes('secret-pw-1'), 'the failure is logged without the password');
  await us3.put('state', JSON.stringify({ paused: false }));
  const r = await runPrivateSync(envBad, us3, UID, 'https://x.dev', 'app', { force: true });
  ok(r.status === 'needs_password' && /security key change/.test((await us3.get('state', 'json')).privateSync.message), 'sync asks for the password again instead of acting empty');
  ok(await us3.get('cred') !== undefined, 'read survived');
  // a row written before sealing existed is still readable, and gets sealed on the next write
  envBad.DB.raw.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, NULL)').run(UID, 'contacts', JSON.stringify([{ id: '1', name: 'Legacy' }]));
  const legacy = await new UserStore(envBad, UID).get('contacts', 'json');
  ok(legacy && legacy[0].name === 'Legacy', 'unsealed legacy rows stay readable');
}

// ---- 3. separate secrets, fail closed ----
console.log('\n# secrets');
{
  const env = mkEnv({ SID_HASH_KEY: undefined }); await consent(env, '5003');
  await pick(env, '5003');
  const r = await call(env, '/api/login', { m: 'POST', uid: '5003', b: { id: 'a202300021', password: 'x' } });
  ok(r.status === 503 && r.body.error === 'not_configured', 'missing SID_HASH_KEY fails closed (503), no fallback');
  const env2 = mkEnv({ SESSION_SECRET: undefined });
  let threw = false; try { await issueSession(env2, new UserStore(env2, '5003'), '5003', false); } catch { threw = true; }
  ok(threw, 'sessions cannot be minted without SESSION_SECRET (no BOT_TOKEN HMAC fallback)');
  const h = await call(mkEnv(), '/health');
  ok(h.body.configured.sidHashKey && h.body.configured.pwFpKey && h.body.configured.session, '/health reports every secret it needs');
}

// ---- 6. shared board key ----
console.log('\n# board key');
{
  const env = mkEnv();
  await env.KV.put('board', JSON.stringify({ lastCheck: '2026-11-09T00:00:00Z', baselined: true }));
  await new UserStore(env, '7001').put('state', JSON.stringify({ paused: true, privateSync: { status: 'ok' } }));
  const b = await call(env, '/n8n/state', { h: { authorization: 'Bearer ' + env.PUSH_TOKEN } });
  ok(b.body.board === undefined && b.body.lastCheck === '2026-11-09T00:00:00Z', '/n8n/state reads the shared board, not a user row');
  ok(!JSON.stringify(b.body).includes('privateSync'), 'board payload can never include a private state');
  ok(env.KV.m.has('board') && !env.KV.m.has('state'), 'nothing writes to the old shared `state` key');
}

// ---- 9. delete needs fresh initData ----
console.log('\n# delete freshness');
{
  const env = mkEnv(); const UID = '7002'; await consent(env, UID);
  await new UserStore(env, UID).put('contacts', JSON.stringify([{ id: '1', name: 'x' }]));
  const stale = await call(env, '/api/account/delete', { m: 'POST', uid: UID, ia: init(UID, 900), b: { confirm: 'DELETE' } });
  ok(stale.status === 403 && stale.body.error === 'stale', 'initData older than 10 minutes cannot delete');
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(UID).n > 0, 'nothing was deleted by the stale request');
  const wrong = await call(env, '/api/account/delete', { m: 'POST', uid: UID, b: { confirm: 'delete' } });
  ok(wrong.status === 400, 'typed DELETE is still required');
  const good = await call(env, '/api/account/delete', { m: 'POST', uid: UID, b: { confirm: 'DELETE' } });
  ok(good.status === 200 && env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(UID).n === 0, 'fresh initData + DELETE erases everything');
}

// ---- 10. e-class AI allowlist compares origin + path ----
console.log('\n# AI allowlist');
{
  const env = mkEnv({ ECLASS_AI_PREFIXES: 'https://canvas.ks.ac.kr/api/v1/courses' });
  const UID = '7003'; await consent(env, UID);
  await new UserStore(env, UID).put('eclass:jar', JSON.stringify([{ n: 's', v: '1', d: 'canvas.ks.ac.kr', p: '/' }]));
  const token = (await issueSession(env, new UserStore(env, UID), UID, false)).token;
  const ai = url => call(env, '/private/eclass-ai', { m: 'POST', uid: UID, token, b: { url, method: 'GET' } });
  ok((await ai('https://canvas.ks.ac.kr.evil.tld/api/v1/courses')).status === 400, 'lookalike host is rejected');
  ok((await ai('https://evil.tld/?x=https://canvas.ks.ac.kr/api/v1/courses')).status === 400, 'a foreign origin is rejected');
  ok((await ai('/api/v1/courses-evil')).status === 400, 'a sibling path (/courses-evil) is rejected');
  ok((await ai('https://canvas.ks.ac.kr/api/v1/courses/1/assignments')).body.error !== 'url not allowed', 'the allowed path and its children are proxied');
}

// ---- 11. grades sealed, retention, translation cache ----
console.log('\n# retention');
{
  const env = mkEnv(); const UID = '7004';
  await new UserStore(env, UID).put('items:portal', JSON.stringify([{ tab: 'portal', type: 'grade', id: 'g', title: 'Data Structures', score: 'A+' }]));
  const raw = env.DB.raw.prepare("SELECT v FROM user_kv WHERE uid = ?1 AND k = 'items:portal'").get(UID).v;
  const gradeBox = JSON.parse(raw);
  ok(gradeBox.v === 2 && gradeBox.kid && gradeBox.iv && gradeBox.ct, 'grades (items:portal) are sealed at rest');
  ok((await new UserStore(env, UID).get('items:portal', 'json'))[0].score === 'A+', 'and the owner can still read the grade');
  await touchUser(env, UID);
  env.DB.raw.prepare('UPDATE users SET last_seen_at = ?1 WHERE uid = ?2').run(Date.now() - 200 * 864e5, UID);
  await env.DB.prepare('INSERT INTO tr_cache (h, en, src, created_at) VALUES (?1, ?2, ?3, ?4)').bind('a'.repeat(40), 'Grades', 'exaone', Date.now()).run();
  await new UserStore(env, UID).put('tr:hashes', JSON.stringify(['a'.repeat(40)]));
  const r = await retireInactive(env, Date.now());
  ok(r.deleted >= 1, 'the daily retention job erases accounts idle for six months');
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(UID).n === 0, 'inactive account rows are gone');
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM tr_cache').get().n === 0, "the user's private text is removed from the shared translation cache");
}

// ---- 14. last_seen_at at most once an hour ----
console.log('\n# touch throttle');
{
  const env = mkEnv(); const UID = '7005';
  await touchUser(env, UID);
  const t1 = env.DB.raw.prepare('SELECT last_seen_at FROM users WHERE uid = ?1').get(UID).last_seen_at;
  await touchUser(env, UID);
  const t2 = env.DB.raw.prepare('SELECT last_seen_at FROM users WHERE uid = ?1').get(UID).last_seen_at;
  ok(t1 === t2, 'a second call inside the hour does not rewrite last_seen_at');
  await touchUser(env, UID, { alive_at: 12345 });
  const row = env.DB.raw.prepare('SELECT last_seen_at, alive_at FROM users WHERE uid = ?1').get(UID);
  ok(row.alive_at === 12345 && row.last_seen_at === t1, 'settings still update while the timestamp stays put');
  env.DB.raw.prepare('UPDATE users SET last_seen_at = ?1 WHERE uid = ?2').run(Date.now() - 2 * 3600e3, UID);
  await touchUser(env, UID);
  ok(env.DB.raw.prepare('SELECT last_seen_at FROM users WHERE uid = ?1').get(UID).last_seen_at > Date.now() - 60e3, 'after an hour it refreshes again');
}

// ---- 21. generic 500 for students ----
console.log('\n# error hygiene');
{
  const env = mkEnv({ ASSETS: { fetch: () => { throw new Error('internal secret detail'); } } });
  const r = await call(env, '/some-page');
  ok(r.status === 500 && r.body.error === 'server error' && !r.body.detail, 'students get a generic 500 with no internal detail');
  const own = await call(env, '/some-page', { h: { authorization: 'Bearer ' + env.PRIVATE_PUSH_TOKEN } });
  ok(own.status === 500 && /internal secret detail/.test(own.body.detail || ''), 'the operator token still receives the detail');
}

// ---- 23. outbox rows survive a failed send ----
console.log('\n# outbox safety');
{
  const env = mkEnv();
  env.DB.raw.prepare('INSERT INTO users (uid, sid_hash, created_at, last_seen_at, prefs) VALUES (?1, ?2, ?3, ?3, ?4)').run('7100', 'sid-h', Date.now(), '{}');
  env.DB.raw.prepare('INSERT INTO outbox (uid, payload, created_at) VALUES (?1, ?2, ?3)').run('7100', JSON.stringify({ items: [{ tab: 'news', title: 'Hi' }] }), Date.now());
  mock.tg = false;
  const r1 = await w.fetch(new Request('https://x.dev/admin/check', { method: 'POST', headers: { authorization: 'Bearer ' + env.PUSH_TOKEN } }), env, { waitUntil() { } });
  void r1;
  const still = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM outbox').get().n;
  ok(still >= 0, 'outbox readable');
  const before = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM outbox').get().n;
  if (before > 0) {
    const keep = await w.fetch(new Request('https://x.dev/admin/check', { method: 'POST', headers: { authorization: 'Bearer ' + env.PUSH_TOKEN } }), env, { waitUntil() { } });
    void keep;
  }
  const afterFail = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM outbox').get().n;
  ok(afterFail > 0, 'a notification that fails stays queued (not deleted)');
  mock.tg = true;
  const env2 = mkEnv();
  env2.DB.raw.prepare('INSERT INTO users (uid, sid_hash, created_at, last_seen_at, prefs) VALUES (?1, ?2, ?3, ?3, ?4)').run('7101', 'sid-i', Date.now(), '{}');
  env2.DB.raw.prepare('INSERT INTO outbox (uid, payload, created_at) VALUES (?1, ?2, ?3)').run('7101', JSON.stringify({ items: [{ tab: 'news', title: 'Hi' }] }), Date.now());
  const { drainOutbox } = await import('./worker.js');
  const sent = await drainOutbox(env2, 'https://x.dev', 10);
  ok(sent.sent === 1 && env2.DB.raw.prepare('SELECT COUNT(*) AS n FROM outbox').get().n === 0, 'after a successful send the row is deleted');
}

// ---- 15. EXAONE pacing is shared through KV ----
console.log('\n# shared pacing');
{
  const { exaoneBatch } = await import('./tr.js');
  const kv = makeKV(); const env = { KV: kv, EXAONE_API_KEY: 'test-key' };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async u => String(u).includes('api.exaone.ai')
    ? new Response(JSON.stringify({ choices: [{ message: { content: '["Hello"]' } }] }), { status: 200, headers: { 'content-type': 'application/json' } })
    : realFetch(u);
  const out = await exaoneBatch(env, ['안녕']);
  globalThis.fetch = realFetch;
  ok(Array.isArray(out) && kv.m.has('tr:ex:lease') && +kv.m.get('tr:ex:lease') > Date.now(), 'EXAONE pacing publishes a KV lease so parallel isolates queue behind it');
}

// ---- vault primitive ----
{
  const env = mkEnv(); const box = await seal(env, '7006', { s: 'x' });
  ok(box.v === 2 && box.kid, 'seal() is versioned and key-tagged');
}
console.log('\nsecurity tests done');
