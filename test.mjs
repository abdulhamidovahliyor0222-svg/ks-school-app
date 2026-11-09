import w, { verifyInitData } from './worker.js';
import crypto from 'node:crypto';
const kv = new Map(); const KV = { get: async (k, t) => { const v = kv.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => kv.set(k, v) };
const BOT = '123:TESTTOKEN', env = { KV, BOT_TOKEN: BOT, ALLOWED_USER_ID: '42', PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40), ASSETS: { fetch: () => new Response('asset') }, KS_PORTAL_ID: 'a2023690634', KS_PORTAL_PASSWORD: 'Corr3ct-Horse!' };
const sent = []; globalThis.fetch = async (u, o) => { sent.push([String(u), o && o.body]); return new Response(JSON.stringify({ ok: true })); };
function mkInit(id, age = 0) { const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'x', user: JSON.stringify({ id, first_name: 'Ali' }) }); const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n'); const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest(); p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex')); return p.toString(); }
const call = (path, { m = 'GET', h = {}, b } = {}) => w.fetch(new Request('https://x.dev' + path, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }), env, { waitUntil: () => {} }).then(async r => [r.status, await r.json().catch(() => null)]);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const IA = { 'x-init-data': mkInit(42) }, A = { ...IA };
ok((await call('/api/feed'))[0] === 403, 'no initData -> 403');
ok((await call('/api/feed', { h: { 'x-init-data': mkInit(7) } }))[1].why === 'not allowed', 'other user rejected');
ok((await call('/api/feed', { h: { 'x-init-data': mkInit(42, 90000) } }))[1].why === 'expired', 'expired rejected');
ok((await call('/api/feed', { h: { 'x-init-data': mkInit(42).replace('Ali', 'Bob') } }))[1].why === 'bad signature', 'tampered rejected');
ok((await call('/api/feed', { h: IA }))[0] === 401, 'valid initData without session -> 401');
{ const lr = await call('/api/login', { m: 'POST', h: IA, b: { id: 'a2023690634', password: 'Corr3ct-Horse!' } }); ok(lr[0] === 200 && /^v1\./.test(lr[1].token), 'login ok'); A['x-session'] = lr[1].token; }
const SAVED_PW = env.KS_PORTAL_PASSWORD; delete env.KS_PORTAL_PASSWORD; // legacy tests below expect no portal password
ok((await call('/api/feed', { h: A }))[0] === 200, 'valid initData + session ok');
ok((await call('/push', { m: 'POST', b: { items: [] } }))[0] === 401, 'push needs token');
env.ALI_CHAT_ID = '42';
let r = await call('/push', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN }, b: { items: [{ tab: 'news', id: 'MN091:1', title: 'Hello <b>', url: 'https://kscms.ks.ac.kr/a' }, { tab: 'bogus', title: 'x' }], lastCheck: 'now' } });
ok(r[1].added === 1 && r[1].notified, 'push adds 1 + notifies');
ok(sent.at(-1)[1].includes('Open in app') && sent.at(-1)[1].includes('&lt;b&gt;'), 'notify escaped + web_app button');
r = await call('/push', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN }, b: { items: [{ tab: 'news', id: 'MN091:1', title: 'Hello' }] } });
ok(r[1].added === 0, 'dedupe public');
ok((await call('/push/private', { m: 'POST', h: { authorization: 'Bearer ' + env.PUSH_TOKEN }, b: { source: 'eclass', title: 'x' } }))[0] === 401, 'private rejects public token');
const PH = { authorization: 'Bearer ' + env.PRIVATE_PUSH_TOKEN };
r = await call('/push/private', { m: 'POST', h: PH, b: { source: 'eclass', type: 'assignment', title: 'Report 3', course: 'DS', due: '2026-11-10 23:59', url: 'javascript:alert(1)' } });
ok(r[1].added === 1, 'private single add');
r = await call('/push/private', { m: 'POST', h: PH, b: { items: [{ source: 'eclass', type: 'assignment', title: 'Report 3', course: 'DS', due: '2026-11-10 23:59' }, { source: 'portal', type: 'grade', title: 'Korean', score: 'A+' }, { source: 'news', title: 'no' }] } });
ok(r[1].added === 1, 'private dedupe + rejects non-private source');
r = await call('/api/feed', { h: A });
ok(r[1].items.eclass[0].url === '' && r[1].items.portal[0].score === 'A+' && r[1].state.privateSync.status === 'ok', 'feed content, js: url stripped, sync ok');
await call('/api/state', { m: 'POST', h: A, b: { paused: true, alerts: { jobs: false, evil: true } } });
r = await call('/n8n/state', { h: { authorization: 'Bearer ' + env.PUSH_TOKEN } });
ok(r[1].paused === true && r[1].alerts.jobs === false && !('evil' in r[1].alerts), 'state toggles');
r = await call('/api/sync', { m: 'POST', h: A, b: {} });
ok((await call('/private/sync', { h: PH }))[1].status === 'needs_password', 'sync without password secret -> needs_password');
ok((await call('/private/status', { m: 'POST', h: PH, b: { status: 'otp_needed' } }))[1].privateSync.status === 'otp_needed', 'otp state');

globalThis.__ctx = 1;
ok((await call('/api/check', { m: 'POST', h: A, b: {} }))[1].ok, 'check runs');
ok((await call('/api/check', { m: 'POST', h: A, b: {} }))[1].throttled, 'check throttled');
ok((await call('/api/check', { m: 'POST', h: A, b: { force: true } }))[1].ok, 'force check');
r = await call('/health'); ok(r[1].ok, 'health');
import fs from 'node:fs';
import { parseBoard } from './worker.js';
const rows = parseBoard(fs.readFileSync('/tmp/b.html', 'utf8'), 'MN091', 'news', 'Campus notices');
ok(rows.length === 20 && rows[0].id === 'MN091:180636', 'parseBoard real page');
env.TG_WEBHOOK_SECRET = 's3';
ok((await call('/tg/webhook', { m: 'POST', b: {} }))[0] === 401, 'tg webhook needs secret');
sent.length = 0; await call('/tg/webhook', { m: 'POST', h: { 'x-telegram-bot-api-secret-token': 's3' }, b: { message: { from: { id: 42 }, chat: { id: 42, type: 'private' }, text: '/start' } } });
ok(sent[0] && sent[0][1].includes('Open app'), 'tg /start -> open app button');
sent.length = 0; await call('/tg/webhook', { m: 'POST', h: { 'x-telegram-bot-api-secret-token': 's3' }, b: { message: { from: { id: 9 }, chat: { id: 9, type: 'private' }, text: '/start' } } });
ok(sent[0] && sent[0][1].includes('private'), 'stranger told private');
// UI v3: contacts endpoint
r = await call('/api/contacts', { h: A }); ok(r[0] === 200 && Array.isArray(r[1].contacts) && r[1].contacts.length === 0, 'contacts empty by default');
r = await call('/api/contacts', { m: 'POST', h: A, b: { contacts: [{ name: 'Prof. Kim', email: 'kim@ks.ac.kr', course: 'DS' }, { name: 'Bad', email: 'x<script>' }, { email: 'noname@ks.ac.kr' }] } });
ok(r[1].contacts.length === 1 && r[1].contacts[0].email === 'kim@ks.ac.kr', 'contacts validated + saved');
ok((await call('/api/contacts', { h: { 'x-init-data': mkInit(7) } }))[0] === 403, 'contacts need auth');
r = await call('/push/private', { m: 'POST', h: PH, b: { source: 'portal', type: 'timetable', title: 'DS', day: 'Tue', professor: 'Kim', email: 'kim@ks.ac.kr' } });
r = await call('/api/feed', { h: A }); ok(r[1].items.portal.some(i => i.email === 'kim@ks.ac.kr'), 'email read field passes through');

// ---- sign-in / session ----
{
  env.KS_PORTAL_PASSWORD = SAVED_PW;
  const PW = 'Corr3ct-Horse!', L = (b, h = IA) => call('/api/login', { m: 'POST', h, b });
  const raw = async (b) => { const r = await w.fetch(new Request('https://x.dev/api/login', { method: 'POST', headers: IA, body: JSON.stringify(b) }), env, { waitUntil() {} }); return r.text(); };
  ok((await L({ id: 'a2023690634', password: PW }, {}))[0] === 403, 'login requires initData');
  ok((await L({ id: 'a2023690634', password: PW }, { 'x-init-data': mkInit(7) }))[0] === 403, 'login rejects other telegram user');
  const t12 = (await L({ id: 'A2023690634 ', password: PW }))[1]; const t30 = (await L({ id: 'a2023690634', password: PW, keep: true }))[1];
  const d12 = Date.parse(t12.exp) - Date.now(), d30 = Date.parse(t30.exp) - Date.now();
  ok(d12 > 11.9 * 36e5 && d12 <= 12 * 36e5 && d30 > 29.9 * 864e5 && d30 <= 30 * 864e5, '12h vs 30d session expiry');
  let body = await raw({ id: 'a2023690634', password: PW }); ok(!body.includes(PW), 'password never echoed (success)');
  body = await raw({ id: 'a2023690634', password: 'wrong-pw-xyz' }); ok(!body.includes('wrong-pw-xyz') && !body.includes(PW) && JSON.parse(body).left === 4, 'wrong password -> 401, not echoed, 4 left');
  ok((await L({ id: 'someoneelse', password: PW }))[0] === 401, 'wrong id rejected');
  ok((await L({ id: 'a2023690634', password: PW.slice(0, -1) }))[0] === 401, 'prefix password rejected');
  ok((await L({ id: 'a2023690634', password: '' }))[0] === 401, 'empty password rejected');
  const r5 = await L({ id: 'a2023690634', password: 'nope' }); ok(r5[0] === 429 && r5[1].error === 'locked' && r5[1].retryInSec === 900, '5th failure -> 15 min lockout');
  ok((await L({ id: 'a2023690634', password: PW }))[0] === 429, 'locked even with right password');
  const f = JSON.parse(kv.get('auth:fail')); f.until = Date.now() - 1; kv.set('auth:fail', JSON.stringify(f));
  ok((await L({ id: 'a2023690634', password: PW }))[0] === 200, 'login works after cooldown');
  ok(!kv.has('pw') && ![...kv.values()].some(v => String(v).includes(PW)), 'password not stored in KV');
  const S = t30.token, H = s => ({ ...IA, 'x-session': s });
  ok((await call('/api/feed', { h: H(S) }))[0] === 200, 'session works on feed');
  for (const [pth, m] of [['/api/state', 'POST'], ['/api/check', 'POST'], ['/api/sync', 'POST'], ['/api/contacts', 'GET'], ['/api/otp', 'POST'], ['/private/eclass-submit', 'POST'], ['/private/eclass-ai', 'POST']])
    ok((await call(pth, { m, h: IA, b: m === 'POST' ? {} : undefined }))[0] === 401, pth + ' requires session');
  const parts = S.split('.'); const tam = [parts[0], parts[1], String(+parts[2] + 864e5 * 365), parts[3], parts[4]].join('.');
  ok((await call('/api/feed', { h: H(tam) }))[1].why === 'bad session', 'tampered expiry rejected');
  ok((await call('/api/feed', { h: H(S.slice(0, -1) + (S.endsWith('0') ? '1' : '0')) }))[1].why === 'bad session', 'tampered signature rejected');
  const { issueSession } = await import('./worker.js');
  const old = await issueSession(env, 42, false, Date.now() - 13 * 36e5);
  ok((await call('/api/feed', { h: H(old.token) }))[1].why === 'session expired', 'expired session rejected');
  const other = await issueSession(env, 7, true);
  ok((await call('/api/feed', { h: H(other.token) }))[1].why === 'bad session', 'session for other uid rejected');
  ok((await call('/api/logout', { m: 'POST', h: H(S), b: {} }))[0] === 200, 'logout ok');
  ok((await call('/api/feed', { h: H(S) }))[1].why === 'signed out', 'token revoked after logout');
  const e2 = { ...env }; delete e2.KS_PORTAL_PASSWORD;
  const nc = await w.fetch(new Request('https://x.dev/api/login', { method: 'POST', headers: IA, body: '{"id":"a","password":"b"}' }), e2, { waitUntil() {} });
  ok(nc.status === 503, 'login not_configured when secret missing');
  const src = (await import('node:fs')).readFileSync('./worker.js', 'utf8'); const lg = src.slice(src.indexOf('async function handleLogin'), src.indexOf('function safeEq'));
  ok(!/console\./.test(lg) && !/fetch\(/.test(lg), 'login handler never logs and never calls the portal');
}
