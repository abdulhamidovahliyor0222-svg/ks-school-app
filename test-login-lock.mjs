// Login in-progress lock: short TTL, finally release, expired/null-exp rows are stale,
// 409 includes a retry countdown, /api/login/status can be polled, and the client
// must not abort /api/login at the short 15s/18s cap or clear a Stay-signed-in token
// just because /api/me ran before the session was loaded.
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';
import w, { CONSENT_VERSION, issueSession, LOGIN_BUSY_TTL_SEC, loginBusyBody, readLoginBusyUntil } from './worker.js';
import { UserStore, LOCK_KEYS } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const BOT = '321:LOGINLOCK';
const K1 = Buffer.from('a'.repeat(32)).toString('base64');
const SECRETS = { SESSION_SECRET: 'session-secret-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: K1 };
const mkEnv = (over = {}) => ({ DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, ...SECRETS, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ASSETS: { fetch: () => new Response('asset') }, ...over });

const mock = { portal: 0 };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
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
const call = async (env, path, { m = 'GET', uid = '8001', token, b } = {}) => {
  const headers = { 'x-init-data': init(uid) };
  if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const consent = (env, uid) => call(env, '/api/consent', { m: 'POST', uid, b: { accept: true, version: CONSENT_VERSION } });
const pick = (env, uid) => call(env, '/api/university', { m: 'POST', uid, b: { id: 'ks' } });
const login = async (env, uid, id, password, keep = false) => { await pick(env, uid); return call(env, '/api/login', { m: 'POST', uid, b: { id, password, keep } }); };

console.log('\n# login busy helpers');
{
  ok(LOGIN_BUSY_TTL_SEC >= 60 && LOGIN_BUSY_TTL_SEC <= 90, 'lock TTL is 60–90 seconds (' + LOGIN_BUSY_TTL_SEC + ')');
  ok(LOCK_KEYS.has('login:busy') && LOCK_KEYS.has('eclass:flowlock'), 'login and e-class flow locks are tagged as expiring keys');
  const now = 1_700_000_000_000;
  const until = now + 45_000;
  const body = loginBusyBody(until, now);
  ok(body.error === 'busy' && body.retryAfter === 45 && Date.parse(body.retryAt) === until, '409 body includes retryAt and retryAfter');
  ok(readLoginBusyUntil(JSON.stringify({ until }), now) === until, 'JSON lock value exposes the expiry');
  ok(readLoginBusyUntil('1', now) === 0, 'legacy "1" lock value has no until (treated as unknown)');
  ok(readLoginBusyUntil(JSON.stringify({ until: now - 1000 }), now) === 0, 'an already-elapsed until is not busy');
}

console.log('\n# UserStore expires and deletes stale locks');
{
  const env = mkEnv(); const UID = '8001'; const us = new UserStore(env, UID);
  const past = Date.now() - 1000;
  env.DB.raw.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, ?4)').run(UID, 'login:busy', '1', past);
  ok((await us.get('login:busy')) == null, 'an expired login:busy row is treated as absent');
  ok(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1 AND k = 'login:busy'").get(UID).n === 0, 'the expired row is deleted on read');

  const us2 = new UserStore(env, UID);
  env.DB.raw.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, ?4)').run(UID, 'login:busy', '1', null);
  ok((await us2.get('login:busy')) == null, 'a login:busy row with no TTL is treated as stale');
  ok(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1 AND k = 'login:busy'").get(UID).n === 0, 'the no-TTL lock is deleted on read');

  const us3 = new UserStore(env, UID);
  await us3.put('login:busy', JSON.stringify({ until: Date.now() + 90_000 }), { expirationTtl: 90 });
  const us4 = new UserStore(env, UID);
  const raw = await us4.get('login:busy');
  ok(!!raw && readLoginBusyUntil(raw) > Date.now(), 'a live lock with TTL is still visible');
  await us4.delete('login:busy');
}

console.log('\n# 409 busy, status poll, finally release');
{
  const env = mkEnv(); const UID = '8002';
  await consent(env, UID); await pick(env, UID);
  const until = Date.now() + 80_000;
  await new UserStore(env, UID).put('login:busy', JSON.stringify({ until }), { expirationTtl: 90 });
  const hits = mock.portal;
  const r = await login(env, UID, 'a202388001', 'Correct-Pass-9!');
  ok(r.status === 409 && r.body.error === 'busy', 'a live lock returns 409 busy');
  ok(typeof r.body.retryAt === 'string' && Date.parse(r.body.retryAt) >= until - 1000, '409 includes retryAt');
  ok(r.body.retryAfter >= 1 && r.body.retryAfter <= 90, '409 retryAfter is within the TTL window');
  ok(mock.portal === hits, 'a 409 does not start another portal login');

  const st = await call(env, '/api/login/status', { uid: UID });
  ok(st.status === 200 && st.body.busy === true && st.body.signedIn === false, 'status reports busy while the lock is held');
  ok(Date.parse(st.body.retryAt) > Date.now(), 'status retryAt is in the future');

  // A failed login (wrong password) must release the lock in finally and must not leave it stuck.
  await new UserStore(env, UID).delete('login:busy');
  const wrong = await login(env, UID, 'a202388001', 'nope-wrong');
  ok(wrong.status === 401 && wrong.body.error === 'wrong', 'wrong password still returns 401');
  ok((await new UserStore(env, UID).get('login:busy')) == null, 'finally deleted login:busy after the failed attempt');
  env.DB.raw.prepare('UPDATE login_guard SET until = 0').run();
  env.DB.raw.prepare("DELETE FROM user_kv WHERE k = 'login:guard'").run();
  const st2 = await call(env, '/api/login/status', { uid: UID });
  ok(st2.status === 200 && st2.body.busy === false, 'status reports not busy after finally');

  // An expired leftover row must not 409 a new sign-in.
  env.DB.raw.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, ?4)').run(UID, 'login:busy', '1', Date.now() - 5000);
  const hits2 = mock.portal;
  const okLogin = await login(env, UID, 'a202388001', 'Correct-Pass-9!', true);
  ok(okLogin.status === 200 && /^v1\./.test(okLogin.body.token), 'sign-in succeeds after an expired stale lock is ignored');
  ok(mock.portal > hits2, 'the successful sign-in did reach the (mocked) portal');
  ok((await new UserStore(env, UID).get('login:busy')) == null, 'the successful sign-in released the lock');
  // keep:true issues a 30-day session
  const expMs = Date.parse(okLogin.body.exp);
  ok(expMs - Date.now() > 20 * 864e5, 'Stay signed in issues a long-lived session token');
  const me = await call(env, '/api/me', { uid: UID, token: okLogin.body.token });
  ok(me.status === 200 && me.body.signedIn === true, '/api/me restores signedIn when the stored token is sent');
  const meNoTok = await call(env, '/api/me', { uid: UID });
  ok(meNoTok.status === 200 && meNoTok.body.signedIn === false, '/api/me reports signedIn:false when the session header is missing (why boot must load the token first)');
  const st3 = await call(env, '/api/login/status', { uid: UID, token: okLogin.body.token });
  ok(st3.status === 200 && st3.body.busy === false && st3.body.signedIn === true, 'status can be polled after a finished sign-in without starting a new portal login');
}

console.log('\n# client contracts (timeout, countdown, session restore)');
{
  const app = readFileSync(new URL('./public/app.js', import.meta.url), 'utf8');
  const bootAt = app.indexOf('async function boot()');
  const eventsAt = app.indexOf('// ---------- events');
  ok(bootAt > 0 && eventsAt > bootAt, 'boot() is present');
  const boot = app.slice(bootAt, eventsAt);
  const loadAt = boot.indexOf('Sess.load()');
  const meAt = boot.indexOf("api('/api/me')");
  ok(loadAt >= 0 && meAt > loadAt, 'boot loads the stored session before calling /api/me');
  ok(!/if\s*\([^)]*Sess\.t[^)]*signedIn === false\)\s*\{\s*if \(Sess\.t\) Sess\.clear\(\)/.test(boot), 'boot no longer clears a loaded token just because /api/me ran without it');
  ok(/'\/api\/login': 90000/.test(app) || /pth === '\/api\/login'[\s\S]{0,80}90000/.test(app) || /90000[\s\S]{0,80}\/api\/login/.test(app), '/api/login uses a 90s fetch timeout, not the 15s/18s cap');
  ok(app.includes("api('/api/login/status'") && app.includes('waitForLoginBusy'), 'on timeout or 409 the client polls status instead of re-posting login');
  ok(app.includes("tx('login.alreadyRunningWait'") && app.includes("tx('login.trySignInAgain'"), '409 shows a countdown, then lets the student retry');
}

if (process.exitCode) console.log('\nFAILED');
else console.log('\nall login-lock tests passed');
