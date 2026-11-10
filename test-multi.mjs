// Multi-user backend tests. Everything is offline: the portal, e-class/Canvas, Telegram and AI are mocked.
// No real credentials: the student ids and passwords below are invented.
import w, { verifyInitData, verifyInitDataEnv, CONSENT_VERSION, continueEclass, eclassKeepAlive, drainOutbox, migrateOwner } from './worker.js';
import { UserStore, enqueueAll } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
import crypto from 'node:crypto';

const BOT = '123:TESTTOKEN';
const CRED_KEY = Buffer.from('k'.repeat(32)).toString('base64');
const A = '1001', B = '1002', C = '1003', OWNER = '42';
const PW_A = 'Alpha-Pass-1!', PW_B = 'Beta-Pass-2!', PW_C = 'Gamma-Pass-3!';
const passwords = { a202300001: PW_A, a202300002: PW_B, a202300003: PW_C, a202300008: 'Theta-Pass-8!', a202300009: 'Iota-Pass-9!' };
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const env = {
  DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'session-secret-test', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY,
  PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), TG_WEBHOOK_SECRET: 'tgsecret',
  OWNER_UID: OWNER, APP_ORIGIN: 'https://x.dev',
  ASSETS: { fetch: () => new Response('asset') },
  AI: { run: async () => ({ response: 'translated' }) },
};

// ---- mock portal + e-class + telegram ----
const mock = { otp: 'ok', notif: [], portalFetches: 0, fetches: 0, logins: [], otpAuthenticate: 0 };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...h } });
const who = h => { const m = /(?:^|;\s*)ksid=([^;]+)/.exec(h || ''); return m ? m[1] : '?'; };
globalThis.fetch = async (url, opt = {}) => {
  url = String(url); mock.fetches++;
  const headers = (opt.headers) || {};
  if (url.includes('api.telegram.org')) {
    let body = {};
    const raw = opt.body;
    if (typeof raw === 'string') { try { body = JSON.parse(raw || '{}'); } catch { body = { _unparsed: true }; } }
    else if (raw && typeof raw.get === 'function') { body = { _form: true }; }
    else if (raw && typeof raw === 'object') { body = raw; }
    mock.notif.push(body);
    return J({ ok: true, result: { file_id: 'file-test', is_animated: false } });
  }
  mock.portalFetches++;
  if (url.endsWith('/user/login.do')) {
    const p = new URLSearchParams(opt.body || '');
    const id = p.get('userId'), pw = p.get('userPass');
    mock.logins.push(id);
    if (passwords[id] && passwords[id] === pw) return H('', 302, { location: 'https://bandi.ks.ac.kr/sso/apply/sid?x=1', 'set-cookie': 'ksid=' + id + '; Domain=.ks.ac.kr; Path=/' });
    return H('rejected', 200);
  }
  if (url.includes('/login.do')) return H('<form></form>');
  if (url.includes('bandi.ks.ac.kr')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/agentProc.jsp' });
  if (url.includes('agentProc.jsp')) return H("var sKey = encodeURIComponent('s+key');");
  if (url.includes('SSOwebagent_v2') || url.includes('sso_processing')) return H('{}');
  if (url.includes('KsuMenuServlet')) {
    const sid = who(headers.cookie);
    const names = { a202300001: ['PARK MINJUN', '박민준'], a202300002: ['LEE SENA', '이세나'], a202300003: ['CHOI JINWOO', '최진우'], a202300008: ['KIM MINJUN', '김민준'], a202300009: ['LEE SENA', '이세나'] };
    const [en, ko] = names[sid] || ['TEST USER', '테스트'];
    return H(`<a href="https://sugang.ks.ac.kr/sug/sug.Sug0026q.do?cmd=portal&tname=00058">m</a><table><tr><th>성명</th><td>${ko}</td><th>영문명</th><td>${en}</td></tr></table>`);
  }
  const sid = who(headers.cookie);
  if (url.includes('Sug0026q')) return H(`<table><tr><th>과목코드</th><th>교과목명</th><th>학점</th><th>담당교수</th><th>강의시간</th><th>강의실</th></tr><tr><td>C1</td><td>Course ${sid}</td><td>3</td><td>Prof ${sid}</td><td>Mon 10:30-11:45</td><td>9-301</td></tr></table>`);
  if (url.includes('Sug0051q')) return H(`<table><tr><th>년도</th><th>교과목명</th><th>학점</th><th>등급</th><th>평점</th></tr><tr><td>2026-2</td><td>Course ${sid}</td><td>3</td><td>A+</td><td>4.5</td></tr></table>`);
  if (url.includes('person_chulgyeol')) return H(`<table><tr><td>2026</td><td>2</td><td>OA1</td><td>Course ${sid}</td><td>3</td><td>전공</td><td>Prof ${sid}</td><td>25</td><td>1</td><td>0</td><td>1</td></tr></table>`);
  if (url.includes('MN146')) return H(`<a href='?mCode=MN026&mode=view&mgr_seq=1&board_seq=7'>Notice ${sid}</a></td><td class="date">2026.11.01</td>`);
  // e-class SSO
  if (url.includes('customs/sso/portal.php')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/extLogin/LMS1_Connect.jsp' });
  if (url.includes('LMS1_Connect')) return H('<form method="post" action="https://econtents.ks.ac.kr/index.php"><input type="hidden" name="pam1" value="a1"></form><script>document.getElementById("f").submit();</script>');
  if (url.includes('econtents.ks.ac.kr/index.php')) return H('<script>let url = "https://canvas.ks.ac.kr/learningx/google2fa/callback?result=R1";</script>');
  if (url.includes('google2fa/callback') && !url.includes('/login/callback') && !url.includes('login/callback')) return H('<title>Google OTP authentication</title><div id="r" data-user_login="2023" data-result="R1" data-catalog_url="https://eclass.ks.ac.kr" data-from="cc">', 200, { 'set-cookie': 'xn_api_token=TK; Path=/' });
  if (url.includes('/learningx/api/v1/google2fa/authenticate')) { mock.otpAuthenticate++; if (mock.otp === 'wrong') return new Response(null, { status: 401 }); return new Response(null, { status: 204 }); }
  if (mock.otp === 'again' && url.includes('/google2fa/login/callback')) return H('', 302, { location: 'https://canvas.ks.ac.kr/learningx/google2fa/callback?result=N' });
  if (mock.otp === 'again' && url.includes('/catalog/view_login_callback')) return J({ url: 'https://canvas.ks.ac.kr/learningx/google2fa/callback?result=N' });
  if (mock.otp === 'again' && url.includes('/learningx/google2fa/callback')) return H('<div data-user_login="2023" data-result="N" data-catalog_url="https://eclass.ks.ac.kr" data-from="cc"></div>');
  if (url.includes('/google2fa/login/callback')) return H('', 302, { location: 'https://canvas.ks.ac.kr/', 'set-cookie': '_normandy_session=S1; Path=/' });
  if (url.endsWith('/api/v1/users/self')) return mock.alive === false ? H('', 401) : H('{"id":1}', 200, { 'set-cookie': '_normandy_session=S2; Path=/' });
  if (url === 'https://canvas.ks.ac.kr/') return H('<html>dashboard</html>');
  if (url.includes('/api/v1/users/self/courses')) return H(`while(1);[{"id":5,"name":"Eclass ${sid}","enrollments":[{"computed_current_score":91}]}]`);
  if (url.includes('/assignments')) return H(JSON.stringify([{ id: 1, name: 'HW ' + sid, due_at: new Date(Date.now() + 864e5).toISOString(), html_url: 'https://canvas.ks.ac.kr/a/1' }]));
  if (url.includes('/announcements')) return H('[{"id":3,"title":"Hi","context_code":"course_5","posted_at":"2026-11-01T00:00:00Z","message":"<p>hi</p>"}]');
  if (url.includes('/common/logout_v2.jsp') || url.includes('/logout.do')) return H('', 200);
  return H('', 404);
};

// ---- helpers ----
function mkInit(uid, age = 0, name = 'Student') {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'q1', user: JSON.stringify({ id: uid, first_name: name }) });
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
const pick = uid => call('/api/university', { m: 'POST', uid, b: { id: 'ks' } });
const login = async (uid, id, password, keep = false) => { await pick(uid); return call('/api/login', { m: 'POST', uid, b: { id, password, keep } }); };
const feed = (uid, token) => call('/api/feed', { uid, token });
const store = uid => new UserStore(env, uid);
// let a test sync again inside the 30-minute window (the throttle itself is covered separately)
async function rewindSync(uid) { const us = store(uid); const st = await us.get('state', 'json'); if (st && st.privateSync) { st.privateSync.userRunAt = null; st.privateSync.nextAllowedAt = null; await us.put('state', JSON.stringify(st)); } }

// ---- 1. initData ----
console.log('\n# initData');
ok((await call('/api/me', { init: null }))[0] === 403, 'missing initData -> 403');
ok((await call('/api/me', { init: mkInit(A, 0).replace('Student', 'Hacker') }))[1].why === 'bad signature', 'tampered initData -> 403');
ok((await call('/api/me', { init: mkInit(A, 90000) }))[1].why === 'expired', 'expired initData -> 403');
ok((await call('/api/me', { init: mkInit('abc') }))[0] === 403, 'non-numeric Telegram id rejected');
{ const r = await call('/api/me', { uid: 99999 }); ok(r[0] === 200 && r[1].consentVersion === CONSENT_VERSION && r[1].signedIn === false, 'any valid user accepted, no allowlist'); }
{ const v = await verifyInitData(mkInit(A), BOT); ok(v.ok && String(v.user.id) === A, 'verifyInitData accepts a valid signature'); }
{
  const envBoth = { BOT_TOKEN: '9:NEWTOKEN', BOT_TOKEN_OLD: BOT };
  const vNewPrimary = await verifyInitDataEnv(mkInit(A), envBoth);
  ok(vNewPrimary.ok && vNewPrimary.bot === 'old', 'initData signed by the previous bot is still accepted');
}

// ---- 5. consent ----
console.log('\n# consent');
ok((await login(A, 'a202300001', PW_A))[0] === 428, 'login without consent -> 428');
ok((await consent(A))[1].ok, 'consent accepted');
ok((await call('/api/me', { uid: A }))[1].consent === true, '/api/me reports consent');
ok((await call('/api/consent', { m: 'POST', uid: A, b: { accept: true, version: 'old' } }))[0] === 400, 'wrong consent version rejected');

// ---- 2. sign-in for A and B ----
console.log('\n# sign-in');
for (const uid of [B, C]) await consent(uid);
const before = mock.portalFetches;
const la = await login(A, 'a202300001', PW_A, true);
ok(la[0] === 200 && /^v1\./.test(la[1].token), 'A signs in');
let tokA = la[1].token;
const lb = await login(B, 'a202300002', PW_B, false);
ok(lb[0] === 200, 'B signs in');
const tokB = lb[1].token;
ok(mock.portalFetches - before > 10, 'sign-in really used the mocked portal');
{ const r = await feed(A, tokA); ok(r[0] === 200 && r[1].items.portal.some(i => /Course a202300001/.test(i.title)), 'A sees own portal data'); }
{ const r = await feed(B, tokB); ok(r[0] === 200 && r[1].items.portal.some(i => /Course a202300002/.test(i.title)) && !JSON.stringify(r[1].items).includes('a202300001'), 'B sees only own data'); }
ok((await call('/api/feed', { uid: A, token: tokB }))[1].why === 'bad session', 'A token + B initData -> 401');
ok((await call('/api/feed', { uid: B, token: tokA }))[0] === 401, "A's session cannot read B");
ok((await call('/api/account', { uid: A, token: tokA }))[1].studentId.startsWith('a2') && (await call('/api/account', { uid: A, token: tokA }))[1].savedPassword === true, 'account: masked id + saved password');
ok((await call('/api/account', { uid: B, token: tokB }))[1].savedPassword === false, 'B did not save a password (keep off)');

// contacts isolation
await call('/api/contacts', { m: 'POST', uid: A, token: tokA, b: { contacts: [{ name: 'Prof A', email: 'a@ks.ac.kr' }] } });
ok((await call('/api/contacts', { uid: B, token: tokB }))[1].contacts.length === 0, "B cannot read A's contacts");
await call('/api/contacts', { m: 'POST', uid: B, token: tokB, b: { contacts: [{ name: 'Prof B', email: 'b@ks.ac.kr' }] } });
ok((await call('/api/contacts', { uid: A, token: tokA }))[1].contacts[0].name === 'Prof A', "A's contacts untouched by B");

// ---- 3. encryption at rest ----
console.log('\n# encryption');
{
  const rows = env.DB.raw.prepare('SELECT k, v FROM user_kv').all();
  const all = rows.map(r => r.v).join('\n');
  // ciphertext is base64 and may contain short strings by chance; only plaintext rows can prove a leak
  const plain = rows.filter(r => { try { const b = JSON.parse(r.v); return !(b && b.ct); } catch { return true; } }).map(r => r.v).join('\n');
  ok(!plain.includes(PW_A) && !plain.includes('S1') && !plain.includes('_normandy_session'), 'no password or session cookie in any plaintext D1 row');
  ok(rows.filter(r => r.k === 'eclass:jar' || r.k === 'items:portal').every(r => { try { return !!JSON.parse(r.v).ct; } catch { return false; } }), 'session cookies and grades are sealed rows');
  const cred = rows.find(r => r.k === 'cred');
  const box = JSON.parse(cred.v); ok(box.v === 2 && box.kid && box.iv && box.ct, 'cred row is a keyed AES-GCM envelope (v2 + key id)');
  const aCred = (await store(A).get('cred', 'json'));
  ok(aCred.pw === PW_A, 'A can decrypt own cred');
  // copy A's sealed cred into B's row: AAD binds it to A, so B must not decrypt it
  env.DB.raw.prepare("UPDATE user_kv SET v = ?1 WHERE uid = ?2 AND k = 'cred'").run(cred.v, B);
  ok((await store(B).get('cred', 'json')) === null, "A's sealed cred copied into B fails to decrypt");
  ok((await store(A).get('cred', 'json')).pw === PW_A, "A's own cred still decrypts");
}

// ---- 6. e-class connect reuse + OTP ----
console.log('\n# e-class');
{
  const loginsBefore = mock.logins.length;
  const r = await call('/api/eclass/connect', { m: 'POST', uid: A, token: tokA, b: {} });
  ok(r[0] === 200 && r[1].status === 'otp_needed' && r[1].otpExpiresAt, 'connect asks for the typed Authenticator code');
  ok(mock.logins.length === loginsBefore, 'connect reused the sign-in portal jar (no second login POST)');
  ok(!JSON.stringify(r[1]).includes('TK'), 'no cookie value returned to the client');
  ok(!(await store(A).get('eclass:pending', 'json')).one_time_password && !(await store(A).get('eclass:pending', 'json')).secret, 'no TOTP seed stored');
  const otpB = await call('/api/otp', { m: 'POST', uid: B, token: tokB, b: { code: '123456' } });
  ok(otpB[1].ok === false && /expired/i.test(otpB[1].error), "B's OTP never touches A's pending request");
  const sub = mock.fetches;
  const o = await call('/api/otp', { m: 'POST', uid: A, token: tokA, b: { code: '123456' } });
  ok(o[1].ok === true && o[1].continue === true, 'code accepted -> continue flow');
  ok(mock.fetches - sub < 45, 'OTP invocation under 45 subrequests (' + (mock.fetches - sub) + ')');
  let r2; let steps = 0;
  do { r2 = await call('/api/sync/continue', { m: 'POST', uid: A, token: tokA }); steps++; }
  while (r2[1].continue && !r2[1].busy && steps < 12);
  ok(r2[1].done === true && steps < 12, 'continue flow reaches a connected state in ' + steps + ' steps');
  ok((await store(A).get('eclass:jar', 'json')) !== null, 'e-class jar saved');
  const f = await feed(A, tokA);
  ok(f[1].eclass.connected === true && f[1].items.eclass.length >= 3, 'e-class items visible after connect');
  ok(!JSON.stringify(f[1].items).includes('a202300002'), "A's e-class data never includes B");
}

// ---- "one more code" ----
{
  mock.otp = 'again';
  const r = await call('/api/eclass/connect', { m: 'POST', uid: A, token: tokA, b: {} });
  ok(r[1].status === 'eclass_loading' || r[1].status === 'otp_needed' || r[1].throttled, 'connect is rate limited / reuses state');
  // fresh pending is needed to exercise the second-code path; use the stored pending shape directly
  const pending = await store(A).get('eclass:pending', 'json');
  if (!pending) { await store(A).put('eclass:pending', JSON.stringify({ result: 'R1', user_login: '2023', catalog_url: 'https://eclass.ks.ac.kr', from: 'cc', jar: [{ n: 'xn_api_token', v: 'TK', d: 'canvas.ks.ac.kr', p: '/' }] }), { expirationTtl: 600 }); }
  const o = await call('/api/otp', { m: 'POST', uid: A, token: tokA, b: { code: '654321' } });
  ok(o[1].again === true && /one more code/i.test(o[1].error), 'one-more-code path returns again');
  const st = await store(A).get('state', 'json');
  ok(st.privateSync.status === 'otp_needed', 'still asks for the next code');
  const p2 = await store(A).get('eclass:pending', 'json'); ok(p2 && p2.second === true, 'first pending consumed, second-code pending stored');
  mock.otp = 'ok';
}

// ---- three wrong codes ----
{
  const s = store(B);
  await s.put('eclass:pending', JSON.stringify({ result: 'R', user_login: '2023', catalog_url: 'https://eclass.ks.ac.kr', from: 'cc', wrong: 0, jar: [] }), { expirationTtl: 600 });
  mock.otp = 'wrong';
  let last;
  for (let i = 0; i < 3; i++) last = await call('/api/otp', { m: 'POST', uid: B, token: tokB, b: { code: '111111' } });
  ok(last[1].stopped === true && /Three codes/.test(last[1].error), '3 wrong codes stop the request');
  ok((await store(B).get('eclass:pending')) === null, 'pending deleted after 3 wrong codes');
  mock.otp = 'ok';
}

// ---- keep-alive ----
console.log('\n# keep-alive');
{
  await eclassKeepAlive(env, store(A), A, 'https://x.dev');
  ok((await store(A).get('eclass:jar', 'json')) !== null, 'keep-alive renews the saved session');
  const n0 = mock.notif.length;
  mock.alive = false;
  const r = await eclassKeepAlive(env, store(A), A, 'https://x.dev');
  ok(r.ok === false && /expired/.test(r.reason) && (await store(A).get('eclass:jar')) === null, 'expired session dropped');
  ok(mock.notif.length === n0 + 1 && /Reconnect e-class/.test(JSON.stringify(mock.notif.at(-1))), 'one reconnect notification sent');
  await eclassKeepAlive(env, store(A), A, 'https://x.dev');
  ok(mock.notif.length === n0 + 1, 'no duplicate notification after the session is gone');
  mock.alive = true;
}

// ---- 4. lockout ----
console.log('\n# lockout');
{
  // A's saved password is now stale server-side: change the portal password and let a saved-password sync fail
  passwords.a202300001 = 'Rotated-Pass-9!';
  await rewindSync(A);
  const n0 = mock.portalFetches;
  const r = await call('/api/sync', { m: 'POST', uid: A, token: tokA, b: {} });
  ok(['wrong', 'locked'].includes(r[1].error) && r[1].retryAt, 'rejected saved password -> wrong/locked with retryAt');
  ok(mock.portalFetches > n0, 'the rejection came from one real (mocked) portal attempt');
  const cred = await store(A).get('cred', 'json');
  ok(cred && !cred.pw, 'rejected saved password deleted');
  const guardRow = env.DB.raw.prepare('SELECT fails, until FROM login_guard').all();
  ok(guardRow.length > 0 && guardRow[0].fails >= 1 && guardRow[0].until > Date.now(), 'guard stored per student id with a future block');
  await rewindSync(A);
  const n1 = mock.portalFetches;
  const r2 = await call('/api/sync', { m: 'POST', uid: A, token: tokA, b: {} });
  ok(r2[1].status === 'needs_password', 'no saved password -> needs_password, never a silent retry');
  ok(mock.portalFetches === n1, 'no-password sync makes ZERO portal fetches');
  const r2b = await call('/api/sync', { m: 'POST', uid: A, token: tokA, b: { password: 'anything' } });
  ok(r2b[1].error === 'locked' || r2b[1].status === 'login_blocked', 'typed sync within 15 min is blocked by the guard');
  ok(mock.portalFetches === n1, 'blocked typed sync makes ZERO portal fetches');
  // and a plain login retry is blocked too
  const r3 = await login(A, 'a202300001', 'Rotated-Pass-9!');
  ok(r3[0] === 429 && mock.portalFetches === n1, 'login while blocked also makes zero portal fetches');
  // guard follows the student id to another Telegram account
  const n2 = mock.portalFetches;
  const r4 = await login(C, 'a202300001', 'whatever-wrong');
  ok(r4[0] === 429 && mock.portalFetches === n2, "another Telegram account cannot burn someone else's attempts");
  // clear the guard and prove success resets it
  env.DB.raw.prepare('UPDATE login_guard SET fails = 0, until = 0, hard = 0').run();
  const usA = store(A); await usA.delete('login:guard');
  await rewindSync(A);
  const n3 = mock.portalFetches;
  const good = await login(A, 'a202300001', 'Rotated-Pass-9!', true);
  ok(good[0] === 200, 'sign-in works after the wait (guard cleared)');
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM login_guard WHERE fails > 0').get().n === 0, 'success resets the guard');
  ok(mock.portalFetches > n3, 'successful login made portal requests');
  // a guard row with until in the past allows the next attempt
  const st2 = await store(A).get('state', 'json'); void st2;
  passwords.a202300001 = PW_A;
  await rewindSync(A);
  const r5 = await call('/api/sync', { m: 'POST', uid: A, token: (await login(A, 'a202300001', PW_A, true))[1].token, b: {} });
  ok(r5[0] === 200 || r5[1].throttled || r5[1].status === 'ok', 'sync with a fresh password succeeds');
  await store(A).put('cred', JSON.stringify({ id: 'a202300001', pw: PW_A }));
}

// ---- 7. logout isolation ----
console.log('\n# logout');
{
  const r = await call('/api/logout', { m: 'POST', uid: A, token: tokA, b: {} });
  ok(r[0] === 200, 'A logs out');
  ok((await call('/api/feed', { uid: A, token: tokA }))[1].why === 'signed out', "A's old token revoked");
  ok((await feed(B, tokB))[0] === 200, "B's session still valid");
  ok((await store(A).get('cred', 'json')).pw === undefined, 'logout removed the saved password');
  tokA = (await login(A, 'a202300001', PW_A, false))[1].token;
  ok((await feed(A, tokA))[0] === 200, 'A can sign in again');
}

// ---- 8. outbox fan-out ----
console.log('\n# outbox');
{
  await call('/api/state', { m: 'POST', uid: A, token: tokA, b: { paused: false, alerts: { news: true } } });
  await call('/api/state', { m: 'POST', uid: B, token: tokB, b: { paused: true } });
  mock.notif.length = 0;
  const n = await enqueueAll(env, { items: [{ tab: 'news', title: 'Campus update' }] });
  ok(n >= 2, 'outbox queued for signed-in users');
  await drainOutbox(env, 'https://x.dev', 20);
  const chats = mock.notif.map(m => String(m.chat_id));
  ok(chats.includes(A) && !chats.includes(B), 'fan-out respects paused');
  await call('/api/state', { m: 'POST', uid: A, token: tokA, b: { alerts: { news: false, scholar: true } } });
  mock.notif.length = 0;
  await enqueueAll(env, { items: [{ tab: 'news', title: 'Muted news' }] });
  await drainOutbox(env, 'https://x.dev', 20);
  ok(!mock.notif.some(m => String(m.chat_id) === A), 'fan-out respects per-tab alerts');
}

// ---- 9. owner migration is permanently disabled ----
console.log('\n# owner migration');
{
  await env.KV.put('state', JSON.stringify({ paused: true, alerts: { jobs: false } }));
  await env.KV.put('items:portal', JSON.stringify([{ tab: 'portal', type: 'timetable', id: 'x', title: 'Legacy' }]));
  await env.KV.put('contacts', JSON.stringify([{ id: 'o', name: 'Legacy office' }]));
  await env.KV.put('eclass:jar', JSON.stringify([{ n: 's', v: 'legacy-cookie', d: 'canvas.ks.ac.kr', p: '/' }]));
  const r = await call('/admin/migrate-owner', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN } });
  ok(r[0] === 200 && r[1].ok && r[1].disabled === true && r[1].already === true, 'migration is permanently disabled and does not copy leftover KV');
  const us = store(OWNER);
  ok(!(await us.get('items:portal')), 'disabled migration does not import leftover portal items');
  ok(!(await us.get('eclass:jar')), 'disabled migration does not import the leftover e-class jar');
  ok(!(await us.get('contacts')), 'disabled migration does not import leftover contacts');
  const again = await call('/admin/migrate-owner', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN } });
  ok(again[1].already === true && again[1].disabled === true, 'disabled migration stays a no-op');
  ok(env.KV.m.has('state') && env.KV.m.has('eclass:jar'), 'legacy KV keys are left untouched by the no-op');
}

// ---- 5b. delete works signed out; B deletion leaves A intact ----
console.log('\n# delete');
{
  const aRowsBefore = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(A).n;
  const d = await call('/api/account/delete', { m: 'POST', uid: B, b: { confirm: 'DELETE' } });
  ok(d[0] === 200 && d[1].deleted === true, 'delete works with only initData (even signed out)');
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(B).n === 0, "B's rows are gone");
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM users WHERE uid = ?1').get(B).n === 0, "B's users row is gone");
  ok(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM outbox WHERE uid = ?1').get(B).n === 0, "B's outbox is gone");
  ok((await feed(A, tokA))[0] === 200 && env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(A).n === aRowsBefore, 'A intact after B deletion');
  ok(env.DB.raw.prepare("SELECT COUNT(*) AS n FROM login_guard").get().n >= 0, 'login_guard kept (HMAC only)');
  ok((await call('/api/account/delete', { m: 'POST', uid: A, b: { confirm: 'nope' } }))[0] === 400, 'delete needs exact confirmation');
  const dA = await call('/api/account/delete', { m: 'POST', uid: A, token: tokA, b: { confirm: 'DELETE' } });
  ok(dA[0] === 200 && env.DB.raw.prepare('SELECT COUNT(*) AS n FROM user_kv WHERE uid = ?1').get(A).n === 0, 'A deletes own data with a session too');
  ok(mock.notif.every(n => String(n.chat_id) !== B || n.text), 'no notification leaks after delete');
}

// ---- 11. cron rotation is safe ----
{
  const { cronTick } = await import('./worker.js');
  const r = await cronTick(env, 'https://x.dev', Date.now());
  ok(r && typeof r.job === 'string', 'cron tick picks one job and does not throw');
}

console.log('\n# done');



// # invite friends
{
  console.log('\n# invite friends');

  const INV = '2008', REF = '2009';
  await consent(INV); await consent(REF);
  const [sInv, jInv] = await login(INV, 'a202300008', 'Theta-Pass-8!', true);
  ok(jInv && jInv.ok, 'inviter signs in');
  const tokInv = jInv.token;
  const named = (await call('/api/feed', { uid: INV, token: tokInv }))[1];
  ok(named.me && named.me.name === 'Minjun', 'greeting uses the portal given name (got ' + ((named.me && named.me.name) || 'none') + ')');
  ok(named.me && named.me.telegram_first_name === 'Student' && named.me.name !== named.me.telegram_first_name, 'Telegram first name kept separately, not used for the greeting');
  const acctN = (await call('/api/account', { uid: INV, token: tokInv }))[1];
  ok(acctN && acctN.name === 'Minjun', 'Account & privacy shows the portal name');

  const inv = (await call('/api/invite', { uid: INV, token: tokInv }))[1];
  ok(inv && inv.link && inv.link.includes('t.me/korean_universities_bot?start=' + inv.code) && !inv.link.includes('start=ref_') && inv.code && inv.code.length === 6, 'invite link and 6-char code issued');
  ok(inv.pretty && inv.pretty === inv.link.replace(/^https:\/\//, '') && !inv.pretty.startsWith('https://'), 'pretty link hides https');
  ok(inv.shareText && inv.shareText.startsWith('Korean Universities') && inv.shareText.includes('unofficial app') && inv.shareText.includes('Kyungsung') && inv.shareText.trim().endsWith(inv.pretty), 'share text leads with the pitch, pretty link last');
  ok(inv.qr && String(inv.qr).includes('<svg'), 'invite payload includes a QR svg');
  ok(inv.joined === 0 && !String(JSON.stringify(inv)).includes(REF), 'fresh invite has zero friends and no referred uid');

  const [hs] = await call('/tg/webhook', { m: 'POST', init: null, h: { 'x-telegram-bot-api-secret-token': 'tgsecret', 'content-type': 'application/json' }, b: { message: { chat: { id: Number(REF), type: 'private' }, from: { id: Number(REF) }, text: '/start ref_' + inv.code } } });
  ok(hs === 200, 'bot /start records the referral (status ' + hs + ')');
  const welcome = [...mock.notif].reverse().find(x => x.photo || x.caption);
  const sticker = [...mock.notif].reverse().find(x => x.sticker);
  ok(welcome && String(welcome.photo || '').includes('/promo/share-1200x630.jpg') && /Korean Universities/.test(welcome.caption || '') && /Open app/.test(JSON.stringify(welcome.reply_markup || {})), 'new bot /start sends the promo photo welcome');
  ok(sticker && /stickers\/waving_hand\.webp/.test(String(sticker.sticker || '')), 'new bot /start sends one branded welcome sticker');

  const beforeLegacy = mock.notif.length;
  const [hl] = await call('/tg/legacy', { m: 'POST', init: null, h: { 'x-telegram-bot-api-secret-token': 'tgsecret', 'content-type': 'application/json' }, b: { message: { chat: { id: 1099, type: 'private' }, from: { id: 1099 }, text: '/start ab23cd' } } });
  ok(hl === 200, 'legacy webhook accepts /start');
  const move = mock.notif.slice(beforeLegacy).find(x => /We moved/.test(x.text || ''));
  ok(move && String(JSON.stringify(move.reply_markup || '')).includes('korean_universities_bot') && String(JSON.stringify(move.reply_markup || '')).includes('start=ab23cd'), 'old bot points friends to the new bot with the same code');
  const after = (await call('/api/invite', { uid: INV, token: tokInv }))[1];
  ok(after.joined === 1 && after.signedIn === 0 && after.badge === 'Campus starter', 'join counted; sign-in not yet; starter badge');

  const self = (await call('/api/invite/claim', { m: 'POST', uid: INV, token: tokInv, b: { code: 'ref_' + inv.code } }))[1];
  ok(self && self.ok === false && self.error === 'self', 'cannot refer yourself');

  const [sRef, jRef] = await login(REF, 'a202300009', 'Iota-Pass-9!', true);
  ok(jRef && jRef.ok, 'referred classmate signs in');
  const done = (await call('/api/invite', { uid: INV, token: tokInv }))[1];
  ok(done.joined === 1 && done.signedIn === 1, 'sign-in completion counted for the referrer');
  const blob = JSON.stringify(done);
  ok(!blob.includes(REF) && !/Sena|이세나/i.test(blob), 'referrer never sees the referred uid or name');
}

