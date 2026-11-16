// Launch fixes: portal outages never cost a strike, failed sync retries after 60 s, /api/metric limits, client contracts.
import fs from 'node:fs';
import crypto from 'node:crypto';
import w, { CONSENT_VERSION } from './worker.js';
import { loginOutcome, LoginFailed } from './ks.js';
import { sanitizeCounts, metricAllowed, _resetMetricRate, RATE_MAX } from './metrics.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const BOT = '321:LAUNCHFIX';
const K1 = Buffer.from('a'.repeat(32)).toString('base64');
const mkEnv = () => ({ DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'session-secret-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: K1, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ASSETS: { fetch: () => new Response('a') } });

const mock = { loginResp: null };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
  if (u.endsWith('/user/login.do')) { if (mock.loginResp) return mock.loginResp(); return new URLSearchParams(o.body).get('userPass') === 'Correct-Pass-9!' ? H('', 302, { location: 'https://bandi.ks.ac.kr/x', 'set-cookie': 'a=1; Path=/' }) : H('rejected', 200); }
  if (u.includes('bandi')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/agentProc.jsp' });
  if (u.includes('agentProc')) return H("var sKey=encodeURIComponent('k');");
  if (u.includes('SSOwebagent') || u.includes('sso_processing')) return H('{}');
  if (u.includes('KsuMenuServlet')) return H('<a href="/sug.Sug0026q.do?tname=1">m</a>');
  if (u.includes('Sug0026q')) return H('<table><tr><th>교과목명</th><th>학점</th><th>강의시간</th><th>강의실</th></tr><tr><td>Course</td><td>3</td><td>월 10:00-11:00</td><td>A1</td></tr></table>');
  return H('');
};
function init(uid) {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q', user: JSON.stringify({ id: Number(uid), first_name: 'S' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  p.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(BOT).digest()).update(dcs).digest('hex'));
  return p.toString();
}
const call = async (env, path, { m = 'GET', uid = '9001', b } = {}) => {
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers: { 'x-init-data': init(uid) }, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const setup = async (env, uid) => { await call(env, '/api/consent', { m: 'POST', uid, b: { accept: true, version: CONSENT_VERSION } }); await call(env, '/api/university', { m: 'POST', uid, b: { id: 'ks' } }); };
const guards = env => env.DB.raw.prepare('SELECT COUNT(*) n FROM login_guard').get().n;

console.log('\n# only a wrong-password answer is a strike');
{
  ok(loginOutcome({ status: 200, text: 'wrong' }) instanceof LoginFailed, 'plain 200 answer = wrong password');
  for (const r of [{ status: 503, text: '' }, { status: 502, text: 'x' }, { status: 429, text: '' }, { status: 403, text: '' }, { status: 302, location: 'https://portal.ks.ac.kr/error.jsp', text: '' }])
    ok(!(loginOutcome(r) instanceof LoginFailed), 'not a strike: ' + r.status + ' ' + (r.text || r.location || ''));
  // A wrong-password page can mention maintenance words, so body text never decides the outcome: a 200 is a strike.
  for (const t of ['<h1>일시적 오류가 발생했습니다</h1>', 'Your access is blocked', 'Service under maintenance', '시스템 점검 중'])
    ok(loginOutcome({ status: 200, text: t }) instanceof LoginFailed, 'a 200 page is still a wrong-password strike: ' + t);
  const env = mkEnv(); const U = '9001'; await setup(env, U);
  for (const resp of [() => H('', 503), () => H('', 429), () => { throw new Error('timeout'); }]) {
    mock.loginResp = resp;
    const r = await call(env, '/api/login', { m: 'POST', uid: U, b: { id: 'a202399991', password: 'whatever' } });
    ok(r.status === 502 && r.body.error === 'portal_unavailable', 'outage -> portal_unavailable (' + r.status + ')');
  }
  ok(guards(env) === 0, 'three outages left no strikes');
  mock.loginResp = null;
}

console.log('\n# failed first sync allows Retry after 60 s');
{
  const env = mkEnv(); const U = '9002'; await setup(env, U);
  const l = await call(env, '/api/login', { m: 'POST', uid: U, b: { id: 'a202399992', password: 'Correct-Pass-9!', keep: true } });
  ok(l.status === 200, 'signed in with a saved password');
  const us = new UserStore(env, U);
  const { runPrivateSync } = await import('./worker.js');
  const back = async () => { const st = await us.get('state', 'json'); if (st) { st.privateSync.userRunAt = new Date(Date.now() - 31 * 60e3).toISOString(); await us.put('state', JSON.stringify(st)); } };
  await back();
  mock.loginResp = () => H('', 503);
  const f = await runPrivateSync(env, us, U, 'https://x.dev', 'test', { force: false });
  ok(f.status === 'error', 'sync fails on a portal outage');
  mock.loginResp = null;
  const t1 = await runPrivateSync(env, us, U, 'https://x.dev', 'test', { force: false });
  ok(t1.throttled === true, 'Retry within 60 s is still throttled');
  const st = await us.get('state', 'json'); st.privateSync.userRunAt = new Date(Date.now() - 31 * 60e3 + 61e3 - 61e3 - 0).toISOString();
  const run = Date.parse(st.privateSync.userRunAt); const nextOk = Date.parse((await us.get('state', 'json')).privateSync.nextAllowedAt);
  ok(nextOk - Date.now() <= 60e3 && nextOk - Date.now() > 0, 'failed sync opens Retry in <= 60 s, not 30 min');
  const s2 = await us.get('state', 'json'); s2.privateSync.userRunAt = new Date(Date.now() - 61e3 - 29 * 60e3).toISOString(); await us.put('state', JSON.stringify(s2));
  const t2 = await runPrivateSync(env, us, U, 'https://x.dev', 'test', { force: false });
  ok(!t2.throttled, 'after 60 s Retry runs again');
  const ok2 = await runPrivateSync(env, us, U, 'https://x.dev', 'test', { force: false });
  ok(ok2.throttled === true, 'a successful sync is still throttled for 30 min');
}

console.log('\n# /api/metric limits');
{
  const big = { counts: Object.fromEntries([...Array(30)].map((_, i) => ['s' + i, 9])) };
  ok(Object.keys(sanitizeCounts(big)).length === 0, 'unknown screen names are ignored');
  const c = sanitizeCounts({ counts: { home: 999, login: 7, timetable: 1, perf: 1, more: 1, sync: 1, settings: 1, invite: 1, calendar: 1, ai: 1 } });
  ok(Object.keys(c).length === 8 && c.home === 5 && c.login === 5, 'at most 8 screens per call, each capped at 5');
  _resetMetricRate();
  let allowed = 0; for (let i = 0; i < RATE_MAX + 20; i++) if (metricAllowed('1')) allowed++;
  ok(allowed === RATE_MAX && metricAllowed('2'), RATE_MAX + ' calls per window per user; other users unaffected');
  ok(metricAllowed('1', Date.now() + 11 * 60e3), 'window resets after 10 min');
  _resetMetricRate();
  const env = mkEnv(); let last;
  for (let i = 0; i < RATE_MAX + 5; i++) last = await call(env, '/api/metric', { m: 'POST', uid: '9003', b: { counts: { home: 1 } } });
  ok(last.status === 200 && last.body.limited === true && last.body.recorded === 0, 'worker answers 200 {limited} past the limit');
  const n = env.DB.raw.prepare("SELECT n FROM screen_counts WHERE screen = 'home'").get();
  ok(n && n.n === RATE_MAX, 'only the allowed calls were written to D1');
}

console.log('\n# client contracts');
{
  const app = fs.readFileSync('public/app.js', 'utf8');
  const boot = app.slice(app.indexOf('async function boot()'), app.indexOf('// ---------- events'));
  ok(/bootError\(\)/.test(boot) && boot.indexOf('bootError()') < boot.indexOf('showPicker()'), '/api/me failure shows the error screen before any picker');
  ok(app.includes("data-act=\"bootretry\"") && app.includes("a === 'bootretry'"), 'error screen has a Retry that re-runs boot');
  ok(/r\.done && r\.status === 'ok'\) \{ toast\(tx\('toast\.eclassSynced'\)/.test(app), 'E-class synced toast only when done + status ok');
  ok(/else if \(r\.done\) \{ toast\(/.test(app), 'done with another status shows the error state instead');
}
