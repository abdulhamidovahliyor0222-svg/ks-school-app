// Multi-user backend tests. Everything is offline: the portal, e-class/Canvas, Telegram and AI are mocked.
// No real credentials: the student ids and passwords below are invented.
// Asserts that opening the mini app does not read the database one row at a time.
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

// ---- D1 / KV call counter ----
const cnt = { d1: 0, kv: 0, sqls: [] };
const rawPrepare = env.DB.prepare.bind(env.DB);
env.DB.prepare = sql => { const s = rawPrepare(sql); const wrap = (o, args=[]) => ({ ...o, bind: (...a) => wrap(o.bind(...a), a), first: (...x) => { cnt.d1++; cnt.sqls.push(sql.slice(0, 60) + ' ' + JSON.stringify(args.slice(1))); return o.first(...x); }, all: (...x) => { cnt.d1++; cnt.sqls.push(sql.slice(0, 70)); return o.all(...x); }, run: (...x) => { cnt.d1++; cnt.sqls.push(sql.slice(0, 70)); return o.run(...x); }, _run: o._run }); return wrap(s); };
const rawBatch = env.DB.batch; env.DB.batch = async l => { cnt.d1++; cnt.sqls.push('BATCH x' + l.length); return rawBatch(l); };
for (const k of ['get', 'put', 'delete', 'list']) { const f = env.KV[k]; env.KV[k] = (...a) => { cnt.kv++; return f(...a); }; }
let last = { d1: 0, kv: 0 };
const measure = async (label, fn) => {
  // let work scheduled with ctx.waitUntil (touchUser) settle first, so it is never charged to the next request
  await new Promise(r => setTimeout(r, 25));
  cnt.d1 = 0; cnt.kv = 0; cnt.sqls = [];
  const t = performance.now(); const r = await fn(); last = { d1: cnt.d1, kv: cnt.kv };
  console.log(`${label}: D1 calls ${last.d1}, KV calls ${last.kv}, ${(performance.now() - t).toFixed(1)} ms`);
  if (process.env.V) cnt.sqls.forEach(s => console.log('   ', s));
  return r;
};
const keysOf = o => Object.keys(o || {}).sort().join(',');
const ME_KEYS = 'applock,configured,consent,consentVersion,lang,me,signedIn,university,waitlist';
const FEED_KEYS = 'eclass,invite,items,me,n8n,state,sync';

await consent(A);
const [, lr] = await login(A, 'a202300001', PW_A);
const token = lr && (lr.token || lr.session);
if (!token) { console.log('login failed', lr); process.exit(1); }
// The app stores a language at some point; the missing-lang fallback writes the users row, so measure the steady state.
await call('/api/lang', { m: 'POST', uid: A, b: { lang: 'en' } });
const [meStatus, me] = await measure('GET /api/me (signed in)', () => call('/api/me', { uid: A, token }));
ok(meStatus === 200, '/api/me returns 200');
ok(keysOf(me) === ME_KEYS, '/api/me keeps its top-level keys');
ok(!!me && me.signedIn === true, '/api/me still reports the session as signed in');
ok(last.d1 <= 4, `signed-in /api/me makes at most 4 D1 calls (got ${last.d1})`);

const [feedStatus, fd] = await measure('GET /api/feed', () => feed(A, token));
ok(feedStatus === 200, '/api/feed returns 200');
ok(keysOf(fd) === FEED_KEYS, '/api/feed keeps its top-level keys');
ok(!!fd && !!fd.items && ['news', 'scholar', 'jobs', 'eclass', 'portal'].every(t => Array.isArray(fd.items[t])), '/api/feed still returns all five item lists');
ok(last.d1 <= 6, `/api/feed makes at most 6 D1 calls (got ${last.d1})`);
