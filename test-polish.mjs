// Part 1-4 polish/audit/trust regressions: materials note + Open, user_kv key index, no-op writes,
// the app-wide portal sign-in cap, server-side invite prompt, daily AI meter, and password-page copy.
import fs from 'node:fs';
import crypto from 'node:crypto';
import w, { CONSENT_VERSION, issueSession } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const BOT = '654:POLISHTEST';
const K1 = Buffer.from('b'.repeat(32)).toString('base64');
const mkEnv = () => ({ DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'session-secret-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: K1, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ECLASS_AI_PREFIXES: 'https://canvas.ks.ac.kr/', ASSETS: { fetch: () => new Response('a') } });

const mock = { portalHits: 0 };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) return new Response(JSON.stringify({ ok: true }), { status: 200 });
  if (/portal\.ks\.ac\.kr|bandi\.ks\.ac\.kr|\/user\/login\.do/.test(u)) mock.portalHits++;
  if (u.endsWith('/user/login.do')) return new URLSearchParams(o.body).get('userPass') === 'Correct-Pass-9!' ? H('', 302, { location: 'https://bandi.ks.ac.kr/x', 'set-cookie': 'a=1; Path=/' }) : H('rejected', 200);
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
const call = async (env, path, { m = 'GET', uid = '9001', b, token } = {}) => {
  const headers = { 'x-init-data': init(uid) };
  if (token) headers['x-session'] = token;
  if (b !== undefined) headers['content-type'] = 'application/json';
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const setup = async (env, uid) => {
  await call(env, '/api/consent', { m: 'POST', uid, b: { accept: true, version: CONSENT_VERSION } });
  await call(env, '/api/university', { m: 'POST', uid, b: { id: 'ks' } });
};
const signIn = async (env, uid, sid = 'a202399001') => {
  await setup(env, uid);
  return call(env, '/api/login', { m: 'POST', uid, b: { id: sid, password: 'Correct-Pass-9!', keep: true } });
};
const guards = env => env.DB.raw.prepare('SELECT COUNT(*) n FROM login_guard').get().n;
// Count only real writes (run of INSERT/UPDATE/DELETE); reads still pass through untouched.
function countWrites(env) {
  const orig = env.DB.prepare.bind(env.DB); const c = { n: 0 };
  const wrap = o => {
    const run = o.run.bind(o); o.run = async (...a) => { c.n++; return run(...a); };
    const bind = o.bind.bind(o); o.bind = (...a) => wrap(bind(...a));
    return o;
  };
  env.DB.prepare = sql => {
    const st = orig(sql);
    return /^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql) ? wrap(st) : st;
  };
  return c;
}

console.log('\n# materials: lecture-only note, assignments get Open');
{
  const app = fs.readFileSync('public/app.js', 'utf8');
  const fn = app.slice(app.indexOf('function matItemRow'), app.indexOf('async function loadMatCourses'));
  ok(/const note = it\.kind === 'lecture' \?/.test(fn), 'attendance note exists only for kind === lecture');
  ok(!/it\.kind === 'assignment'\) \?/.test(fn) && !/kind === 'lecture' \|\| it\.kind === 'assignment'/.test(fn), 'assignments never get the attendance note');
  ok(fn.includes('data-open="${esc(it.openUrl)}"') && fn.includes("materials.openEclass"), 'assignment uses the existing data-open path with “Open in e-class”');
}

console.log('\n# user_kv key index (migration 0006)');
{
  const env = mkEnv();
  ok(!!env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='user_kv_k_exp'").get(), 'user_kv_k_exp index is applied');
  ok(!!env.DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='portal_rate'").get(), 'portal_rate table is applied');
  const js = ['store.js', 'worker.js'].map(f => fs.readFileSync(f, 'utf8')).join('\n');
  ok(/FROM user_kv WHERE k =/.test(js), 'the uid-less scan on user_kv still exists (the index covers it)');
  ok(fs.readFileSync('migrations/0006_user_kv_k_index.sql', 'utf8').includes('ON user_kv(k, exp)'), 'migration declares user_kv(k, exp)');
}

console.log('\n# unchanged values are not rewritten');
{
  const env = mkEnv(); const U = '9102';
  await setup(env, U);
  const c = countWrites(env);
  await call(env, '/api/me', { uid: U });
  c.n = 0;
  const again = await call(env, '/api/me', { uid: U });
  ok(again.status === 200 && again.body.signedIn === false, 'repeated /api/me still answers normally');
  ok(c.n === 0, 'repeated /api/me performs zero writes (was ' + c.n + ')');
  const us = new UserStore(env, U);
  await us.put('probe', 'same');
  c.n = 0;
  await us.put('probe', 'same');
  ok(c.n === 0, 'put of a value already read skips the write');
  await us.put('probe', 'changed');
  ok(c.n === 1, 'put of a new value writes once (was ' + c.n + ')');
}

console.log('\n# global portal sign-in cap');
{
  const env = mkEnv(); const U = '9103';
  await setup(env, U);
  const minute = Math.floor(Date.now() / 60000);
  env.DB.raw.prepare('INSERT INTO portal_rate (minute, n) VALUES (?1, 20)').run(minute);
  const before = mock.portalHits;
  const r = await call(env, '/api/login', { m: 'POST', uid: U, b: { id: 'a202399003', password: 'Correct-Pass-9!' } });
  ok(r.status === 429 && r.body.error === 'busy' && r.body.rateLimited === true, 'over the cap returns 429 {error: busy}');
  ok(/Many students are signing in right now/.test(r.body.message || ''), 'friendly translated message is returned');
  ok(r.body.retryAfter >= 1 && r.body.retryAfter <= 60, 'retryAfter is within a minute');
  ok(mock.portalHits === before, 'no portal request was made over the cap');
  ok(guards(env) === 0, 'the cap does not count a strike');
  ok(env.DB.raw.prepare('SELECT n FROM portal_rate WHERE minute = ?1').get(minute).n === 20, 'the counter stays at the cap');
  env.DB.raw.prepare('DELETE FROM portal_rate').run();
  const under = await call(env, '/api/login', { m: 'POST', uid: U, b: { id: 'a202399003', password: 'Correct-Pass-9!' } });
  ok(under.status === 200 && env.DB.raw.prepare('SELECT n FROM portal_rate WHERE minute = ?1').get(minute).n === 1, 'under the cap one attempt is counted and sign-in still works');
}

console.log('\n# invite prompt: server remembers it');
{
  const env = mkEnv(); const U = '9104';
  const l = await signIn(env, U, 'a202399004');
  ok(l.status === 200 && l.body.token, 'signed in to get a session');
  const p = await call(env, '/api/invite/prompted', { m: 'POST', uid: U, token: l.body.token });
  ok(p.status === 200 && p.body.ok === true, 'POST /api/invite/prompted records the prompt');
  const feed = await call(env, '/api/feed', { uid: U, token: l.body.token });
  ok(feed.status === 200 && feed.body.invite.prompted === true, '/api/feed says prompted, so the sheet stays hidden');
  const inv = await call(env, '/api/invite', { uid: U, token: l.body.token });
  ok(inv.status === 200 && inv.body.prompted === true, '/api/invite also carries the flag');
  const app = fs.readFileSync('public/app.js', 'utf8');
  ok(/if \(invData\(\) && invData\(\)\.prompted\) return;/.test(app) && app.includes("tg.CloudStorage.getItem('ks_invite_prompted'"), 'client checks the server flag and Telegram CloudStorage');
  ok(app.includes('if (!afterSignIn) return;'), 'client only prompts right after sign-in');
  const boot = app.slice(app.indexOf('async function boot()'), app.indexOf('// ---------- events'));
  ok(!/maybeInvitePrompt\(false\)/.test(boot), 'a plain reopen never prompts');
}

console.log('\n# AI daily cap: counter, meter, 0-left message');
{
  const env = mkEnv(); const U = '9105';
  const l = await signIn(env, U, 'a202399005');
  const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const key = 'ai:d:' + date;
  env.DB.raw.prepare('INSERT INTO user_kv (uid, k, v, exp) VALUES (?1, ?2, ?3, ?4)').run(U, key, '30', Date.now() + 864e5);
  const feed = await call(env, '/api/feed', { uid: U, token: l.body.token });
  ok(feed.status === 200 && feed.body.eclass.ai.limit === 30 && feed.body.eclass.ai.left === 0, 'feed reports 0 of 30 left');
  const r = await call(env, '/private/eclass-ai', { m: 'POST', uid: U, token: l.body.token, b: { url: 'https://canvas.ks.ac.kr/api/v1/x', method: 'GET' } });
  ok(r.status === 429 && r.body.error === 'rate_limited' && r.body.ai.left === 0, 'AI call over the cap returns 429 with left: 0');
  const kstClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(r.body.ai.resetAt));
  ok(kstClock === '00:00', 'resetAt is midnight KST (got ' + kstClock + ')');
  env.DB.raw.prepare('UPDATE user_kv SET v = ?1 WHERE uid = ?2 AND k = ?3').run('29', U, key);
  const inc = await call(env, '/private/eclass-ai', { m: 'POST', uid: U, token: l.body.token, b: { url: 'https://canvas.ks.ac.kr/api/v1/x', method: 'GET' } });
  ok(inc.status === 409 && inc.body.ai.used === 30 && inc.body.ai.left === 0, 'the counter increments and reaches 30');
  const app = fs.readFileSync('public/app.js', 'utf8');
  ok(app.includes("tx('ai.usesLeft'") && app.includes("tx('ai.noUsesLeft'"), 'app shows the meter and the 0-left message');
  ok(app.includes("'/private/eclass-ai': 25000"), 'AI calls use a 25 s client timeout');
  ok(app.includes("data-act=\\\"airetry\\\"") || app.includes("data-act=\"airetry\""), 'failed AI calls offer Retry');
}

console.log('\n# password page copy (en, uz, ru)');
{
  for (const l of ['en', 'uz', 'ru']) {
    const d = JSON.parse(fs.readFileSync('locales/' + l + '.json', 'utf8'));
    ok(d.password && d.password.title && d.password.sentBody && d.password.savedBody && d.password.eclassBody && d.password.neverBody && d.password.removeBody, l + ': the password page text exists');
    ok(d.login && d.login.passwordHow, l + ': the sign-in link text exists');
  }
  const app = fs.readFileSync('public/app.js', 'utf8');
  ok(app.includes('data-sub="password"') && app.includes("tx('password.title')"), 'Account → new sub-screen is linked');
}

console.log('\n# AI cap: a bad request spends nothing, a good one spends exactly one');
{
  const env = mkEnv(); const U = '9106'; const l = await signIn(env, U, 'a202399006');
  const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); const key = 'ai:d:' + date;
  const bad = await call(env, '/private/eclass-ai', { m: 'POST', uid: U, token: l.body.token, b: { url: 'https://evil.example/x' } });
  ok(bad.status === 400 && bad.body.ai.used === 0 && bad.body.ai.left === 30, 'a URL outside the allowlist is refused without spending a use');
  ok(!env.DB.raw.prepare('SELECT v FROM user_kv WHERE uid = ?1 AND k = ?2').get(U, key), 'and no counter row is written');
  const good = await call(env, '/private/eclass-ai', { m: 'POST', uid: U, token: l.body.token, b: { url: 'https://canvas.ks.ac.kr/api/v1/x', method: 'GET' } });
  ok(good.status === 409 && good.body.ai.used === 1 && good.body.ai.left === 29, 'a valid request spends exactly one use');
  const feed = await call(env, '/api/feed', { uid: U, token: l.body.token });
  ok(feed.body.eclass.ai.used === 1 && feed.body.eclass.ai.left === 29, 'the meter reads the same counter');
  env.DB.raw.prepare('UPDATE user_kv SET v = ?1 WHERE uid = ?2 AND k = ?3').run('30', U, key);
  const over = await call(env, '/private/eclass-ai', { m: 'POST', uid: U, token: l.body.token, b: { url: 'https://canvas.ks.ac.kr/api/v1/x' } });
  ok(over.status === 429 && over.body.ai.left === 0 && env.DB.raw.prepare('SELECT v FROM user_kv WHERE uid = ?1 AND k = ?2').get(U, key).v === '30', 'the counter never passes the cap');
}

console.log('\n# store: a failed write cannot poison the cache');
{
  const env = mkEnv(); const us = new UserStore(env, '9107');
  const write = us.write.bind(us); let boom = true;
  us.write = async (...a) => { if (boom) { boom = false; throw new Error('d1 unavailable'); } return write(...a); };
  let threw = false; try { await us.put('probe', 'v1'); } catch { threw = true; }
  ok(threw, 'the failed put reports the error');
  const c = countWrites(env);
  await us.put('probe', 'v1');
  ok(c.n === 1, 'the same put after the failure still writes (was ' + c.n + ')');
  ok((await new UserStore(env, '9107').get('probe')) === 'v1', 'and the value is really stored');
}

console.log('\n# portal cap fails open when its table is missing');
{
  const env = mkEnv(); const U = '9108'; await setup(env, U);
  env.DB.raw.exec('DROP TABLE portal_rate');
  const before = mock.portalHits;
  const r = await call(env, '/api/login', { m: 'POST', uid: U, b: { id: 'a202399008', password: 'Correct-Pass-9!' } });
  ok(r.status === 200 && r.body.ok === true, 'sign-in still works without portal_rate (migration not applied)');
  ok(mock.portalHits > before, 'the portal request is made instead of a false "many students" refusal');
}

console.log('\n# "Stay signed in": one opt-in flag, off means no saved password');
{
  const app = fs.readFileSync('public/app.js', 'utf8');
  ok(/S\.login = S\.login \|\| \{ keep: false \}/.test(app), 'the sign-in switch starts OFF');
  ok(!/keep !== false/.test(app), 'no "default on" keep check remains');
  ok(app.includes('S.login.keep = !S.login.keep') && app.includes("keep: keep === true"), 'both password switches send the same keep flag');
  ok(!/ppw\.remember|remember:\s*(!!)?remember|remember: !!/.test(app), 'the second password-consent flag is gone from the client');
  ok(app.includes("privacyHtml()") && app.includes("data-act=\"passwordhow\""), 'the password screen links to the privacy notice');
}
{
  const mk = async (uid, sid, keep) => {
    const env = mkEnv(); await setup(env, uid);
    const us = new UserStore(env, uid); await us.put('cred', JSON.stringify({ id: sid, pw: 'Old-Pass-9!' }));
    const token = (await issueSession(env, us, uid, true)).token;
    const r = await call(env, '/api/sync', { m: 'POST', uid, token, b: { password: 'Correct-Pass-9!', keep } });
    return { r, cred: await new UserStore(env, uid).get('cred', 'json') };
  };
  const off = await mk('9109', 'a202399009', false);
  ok(off.r.status === 200 && off.cred && off.cred.id && !off.cred.pw, 'keep off runs the sync and deletes the saved password');
  const on = await mk('9110', 'a202399010', true);
  ok(on.r.status === 200 && on.cred && on.cred.pw === 'Correct-Pass-9!', 'keep on saves the password');
}

console.log('\n# privacy notice: retention, processors, contact (en, uz, ru)');
{
  for (const l of ['en', 'uz', 'ru']) {
    const d = JSON.parse(fs.readFileSync('locales/' + l + '.json', 'utf8'));
    const all = JSON.stringify(d);
    ok(/180/.test(all), l + ': the 180-day retention is stated');
    ok(/Cloudflare/.test(all) && /Telegram/.test(all) && /Sentry/.test(all) && /EXAONE/.test(all) && /Workers AI/.test(all), l + ': every processor is named');
    ok(/support@example\.com/.test(all), l + ': the privacy contact is published');
    ok(!!d.privacy.thirdTitle && !!d.privacy.thirdBody && !!d.privacy.fpBody && !!d.consent.keepBody && !!d.consent.thirdBody, l + ': retention, third-party and fingerprint text exist');
    ok(!!d.materials.viewEclass && !!d.login.stayOff && !!d.account.staySignedIn && !d.account.rememberEncrypted, l + ': one "Stay signed in" name, download-view label, optional copy');
    ok(/'Stay signed in'|Tizimda qolish|Оставаться в системе|Stay signed in/.test(d.account.staySignedIn), l + ': the switch keeps its one name');
  }
  const wsrc = fs.readFileSync('worker.js', 'utf8');
  ok(CONSENT_VERSION === '2026-11-17' && fs.readFileSync('public/app.js', 'utf8').includes("CONSENT_V = '2026-11-17'"), 'the consent version was bumped on both sides');
  ok(/portal:lock/.test(wsrc) && /await us.delete\('portal:lock'\)/.test(wsrc), 'the rejected-password fingerprint is cleared after a successful sign-in');
}
