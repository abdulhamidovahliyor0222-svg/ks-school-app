// Optional Settings app lock: salted PIN hash only, 5-try lockout that requires a
// portal sign-in, no plaintext PIN in storage, and public status never leaks the hash.
import crypto from 'node:crypto';
import w, { CONSENT_VERSION, APPLOCK_MAX_FAILS, isValidApplockPin, publicApplock } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const BOT = '321:APPLOCKTEST';
const K1 = Buffer.from('a'.repeat(32)).toString('base64');
const SECRETS = { SESSION_SECRET: 'session-secret-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: K1 };
const mkEnv = (over = {}) => ({ DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, ...SECRETS, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ASSETS: { fetch: () => new Response('asset') }, ...over });
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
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
function init(uid) {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q', user: JSON.stringify({ id: uid, first_name: 'S' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  return p.toString();
}
const call = async (env, path, { m = 'GET', uid = '9001', token, b } = {}) => {
  const headers = { 'x-init-data': init(uid) };
  if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return { status: r.status, body: await r.json().catch(() => null) };
};

console.log('\n# applock helpers');
ok(APPLOCK_MAX_FAILS === 5, 'lockout is 5 tries');
ok(isValidApplockPin('2580') && !isValidApplockPin('12') && !isValidApplockPin('abcd') && !isValidApplockPin('25800'), 'PIN must be exactly 4 digits');
ok(publicApplock(null).enabled === false && publicApplock({ hash: 'x', fails: 2 }).remaining === 3, 'public status hides the hash and reports remaining tries');

console.log('\n# set, unlock, disable (no plaintext PIN)');
{
  const env = mkEnv(); const UID = '9001';
  await call(env, '/api/consent', { m: 'POST', uid: UID, b: { accept: true, version: CONSENT_VERSION } });
  await call(env, '/api/university', { m: 'POST', uid: UID, b: { id: 'ks' } });
  const login = await call(env, '/api/login', { m: 'POST', uid: UID, b: { id: 'a202399001', password: 'Correct-Pass-9!', keep: true } });
  ok(login.status === 200 && login.body.token, 'Stay signed in succeeds so the app lock can wrap the session');
  const tok = login.body.token;
  const noAuth = await call(env, '/api/applock', { m: 'POST', uid: UID, b: { pin: '2580' } });
  ok(noAuth.status === 401, 'setting a PIN requires a session');
  const bad = await call(env, '/api/applock', { m: 'POST', uid: UID, token: tok, b: { pin: '12' } });
  ok(bad.status === 400 && bad.body.error === 'invalid', 'a short PIN is rejected');
  const set = await call(env, '/api/applock', { m: 'POST', uid: UID, token: tok, b: { pin: '2580', bio: true } });
  ok(set.status === 200 && set.body.ok && set.body.enabled && set.body.bio, 'PIN is saved and biometrics can be opted in');
  ok(!JSON.stringify(set.body).includes('2580') && !set.body.hash && !set.body.salt, 'the set response never returns the PIN, hash, or salt');
  const raw = env.DB.raw.prepare("SELECT v FROM user_kv WHERE uid = ?1 AND k = 'applock'").get(UID).v;
  ok(raw && !raw.includes('2580') && /"hash":"[0-9a-f]{64}"/.test(raw) && /"salt":"[0-9a-f]{32}"/.test(raw), 'storage keeps a salted hash, not the PIN');
  const st = await call(env, '/api/applock', { uid: UID, token: tok });
  ok(st.status === 200 && st.body.enabled && st.body.bio && !st.body.hash, 'GET status reports enabled without the hash');
  const me = await call(env, '/api/me', { uid: UID, token: tok });
  ok(me.status === 200 && me.body.signedIn && me.body.applock.enabled && !JSON.stringify(me.body).includes('2580'), '/api/me includes applock and still omits the PIN');
  const wrong = await call(env, '/api/applock/unlock', { m: 'POST', uid: UID, token: tok, b: { pin: '0000' } });
  ok(wrong.status === 401 && wrong.body.error === 'wrong' && wrong.body.remaining === 4, 'a wrong PIN decrements remaining tries');
  const right = await call(env, '/api/applock/unlock', { m: 'POST', uid: UID, token: tok, b: { pin: '2580' } });
  ok(right.status === 200 && right.body.ok && right.body.remaining === 5, 'the correct PIN unlocks and resets the fail count');
  const needCur = await call(env, '/api/applock', { m: 'POST', uid: UID, token: tok, b: { pin: '1470' } });
  ok(needCur.status === 401, 'changing the PIN requires the current PIN');
  const changed = await call(env, '/api/applock', { m: 'POST', uid: UID, token: tok, b: { pin: '1470', current: '2580' } });
  ok(changed.status === 200 && (await call(env, '/api/applock/unlock', { m: 'POST', uid: UID, token: tok, b: { pin: '1470' } })).status === 200, 'the PIN can be changed with the current PIN');
  const bioOff = await call(env, '/api/applock/bio', { m: 'POST', uid: UID, token: tok, b: { bio: false } });
  ok(bioOff.status === 200 && bioOff.body.bio === false && bioOff.body.enabled, 'biometrics can be turned off without clearing the PIN');
  const off = await call(env, '/api/applock/disable', { m: 'POST', uid: UID, token: tok, b: { pin: '1470' } });
  ok(off.status === 200 && off.body.enabled === false, 'the lock turns off when the current PIN is given');
  ok(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1 AND k = 'applock'").get(UID).n === 0, 'disabling deletes the hash row');
}

console.log('\n# five wrong PINs require a portal sign-in again');
{
  const env = mkEnv(); const UID = '9002';
  await call(env, '/api/consent', { m: 'POST', uid: UID, b: { accept: true, version: CONSENT_VERSION } });
  await call(env, '/api/university', { m: 'POST', uid: UID, b: { id: 'ks' } });
  const login = await call(env, '/api/login', { m: 'POST', uid: UID, b: { id: 'a202399002', password: 'Correct-Pass-9!', keep: true } });
  const tok = login.body.token;
  await call(env, '/api/applock', { m: 'POST', uid: UID, token: tok, b: { pin: '2580' } });
  let last;
  for (let i = 0; i < 5; i++) last = await call(env, '/api/applock/unlock', { m: 'POST', uid: UID, token: tok, b: { pin: '0000' } });
  ok(last.status === 403 && last.body.error === 'applock_locked' && last.body.requireLogin, 'the fifth wrong PIN requires a portal sign-in');
  const stale = await call(env, '/api/feed', { uid: UID, token: tok });
  ok(stale.status === 401, 'the existing session is revoked after the lockout');
  ok(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1 AND k = 'applock'").get(UID).n === 0, 'the PIN hash is cleared so a forgotten PIN is not a permanent trap');
  const again = await call(env, '/api/login', { m: 'POST', uid: UID, b: { id: 'a202399002', password: 'Correct-Pass-9!', keep: true } });
  ok(again.status === 200 && again.body.token !== tok, 'portal sign-in issues a new session after the lockout');
  const st = await call(env, '/api/applock', { uid: UID, token: again.body.token });
  ok(st.status === 200 && st.body.enabled === false, 'after the lockout the student can open the app without the old PIN');
}

console.log('\n# client contracts');
{
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('./public/app.js', import.meta.url), 'utf8');
  ok(app.includes('BiometricManager') && app.includes('requestAccess') && app.includes('authenticate'), 'the client talks to Telegram BiometricManager');
  ok(/showAppLock|applock-gate/.test(app), 'reopening the app can show the lock gate');
  ok(app.includes("sessionStorage") && /ks_applock/.test(app), 'a successful unlock lasts only for this webview session');
}

if (process.exitCode) console.log('\nFAILED');
else console.log('\nall applock tests passed');
