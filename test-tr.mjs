// Translation (dictionary, Workers AI, LG EXAONE) and e-class keep-alive tests. All network calls are mocked.
import { translateItems, DICT, exaoneBatch } from './tr.js';
import { nextHop } from './ks.js';
import { readFileSync } from 'fs';
import { eclassKeepAlive } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const kv = new Map(); let calls = 0;
const env = { KV: { get: async k => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v) }, AI: { run: async (m, i) => { calls++; return { response: 'EN:' + i.messages[1].content }; } } };
const a = [{ title: '장학 안내', status: '결석', course: 'HRM' }];
await translateItems(env, a); const b = [{ title: '장학 안내' }]; await translateItems(env, b);
ok(a[0].status === 'Absent' && a[0].ko.status === '결석', 'dictionary');
ok(a[0].title === 'EN:장학 안내' && a[0].ko.title === '장학 안내' && a[0].course === 'HRM', 'AI + keep original');
ok(b[0].title === 'EN:장학 안내' && calls === 1, 'cached once');

const hp = nextHop({ status: 200, text: readFileSync(new URL('./test-fixture-xnsso-login.html', import.meta.url), 'utf8'), url: 'https://eclass.ks.ac.kr/xn-sso/login.php?a=1' });
ok(hp && hp.url.startsWith('https://econtents.ks.ac.kr/index.php?module=xn_sso2013&act=procXn_sso2013LoginGateway') && hp.url.includes('callback_url='), 'xn-sso login.php → SSO gateway hop');

// keep-alive is per user and only touches the saved e-class jar
const env2 = { DB: makeD1(), KV: makeKV(), CRED_KEY: Buffer.from('c'.repeat(32)).toString('base64'), SESSION_SECRET: 'sess-for-tests', BOT_TOKEN: '1:t', AI: { run: async () => ({ response: 'x' }) } };
const us = new UserStore(env2, '7001');
await us.put('eclass:jar', JSON.stringify([{ n: '_normandy_session', v: 'old', d: 'canvas.ks.ac.kr', p: '/' }]), { expirationTtl: 3600 });
const of = globalThis.fetch; let sent = 0;
globalThis.fetch = async (u) => { const s = String(u); if (s.includes('api.telegram.org')) { sent++; return new Response('{"ok":true}'); } return new Response('{"id":1}', { status: 200, headers: { 'set-cookie': '_normandy_session=new; path=/; secure' } }); };
ok((await eclassKeepAlive(env2, us, '7001')).ok && (await us.get('eclass:jar', 'json')) !== null, 'keep-alive renews the session');
ok(env2.DB.raw.prepare('SELECT eclass_until FROM users WHERE uid = ?1').get('7001').eclass_until > Date.now(), 'eclass_until tracked for scheduling');
globalThis.fetch = async (u) => { const s = String(u); if (s.includes('api.telegram.org')) { sent++; return new Response('{"ok":true}'); } return new Response('', { status: 401 }); };
ok(!(await eclassKeepAlive(env2, us, '7001')).ok && (await us.get('eclass:jar')) === null, 'keep-alive drops a dead session');
ok(sent === 1, 'exactly one reconnect notification');
await eclassKeepAlive(env2, us, '7001'); ok(sent === 1, 'no duplicate notification');
globalThis.fetch = of;

// ---- LG EXAONE ----
const KEY = 'test-exaone-key-not-real';
const mockEx = async (status, body) => { const n = { c: 0 }; globalThis.fetch = async (u, o) => { n.c++; return new Response(body, { status, headers: { 'content-type': 'application/json' } }); }; return n; };
let warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.join(' '));
{
  const { exaoneBatch: ex } = await import('./tr.js?case=ok');
  const n = await mockEx(200, JSON.stringify({ choices: [{ message: { content: '["Hello","World"]' } }] }));
  const out = await ex({ EXAONE_API_KEY: KEY, EXAONE_KEY_EXPIRES: '2099-01-01T00:00:00Z' }, ['안녕', '세계']);
  ok(Array.isArray(out) && out[0] === 'Hello' && out[1] === 'World' && n.c === 1, 'EXAONE batch parsed');
}
{
  const { exaoneBatch: ex } = await import('./tr.js?case=500');
  let seenKey = false; globalThis.fetch = async (u, o) => { seenKey = String(o.headers.authorization).includes(KEY); return new Response('{}', { status: 500 }); };
  ok((await ex({ EXAONE_API_KEY: KEY, EXAONE_KEY_EXPIRES: '2099-01-01T00:00:00Z' }, ['안녕'])) === null, 'EXAONE 500 -> fallback (null)');
  ok(seenKey, 'key sent only as the Authorization header');
}
{
  const { exaoneBatch: ex } = await import('./tr.js?case=401');
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  ok((await ex({ EXAONE_API_KEY: KEY, EXAONE_KEY_EXPIRES: '2099-01-01T00:00:00Z' }, ['안녕'])) === null, 'EXAONE 401 -> fallback');
}
{
  const { exaoneBatch: ex } = await import('./tr.js?case=expired');
  let n = 0; globalThis.fetch = async () => { n++; return new Response('{}', { status: 200 }); };
  ok((await ex({ EXAONE_API_KEY: KEY, EXAONE_KEY_EXPIRES: '2020-01-01T00:00:00Z' }, ['안녕'])) === null && n === 0, 'expired key skips EXAONE entirely (no request)');
}
console.warn = ow;
ok(!warns.some(w => w.includes(KEY)), 'EXAONE key never appears in logs');
// translateItems falls back to Workers AI when EXAONE is unavailable
{
  const { translateItems: ti } = await import('./tr.js?case=fallback');
  const env3 = { KV: { get: async () => null, put: async () => { } }, AI: { run: async () => ({ response: 'Fallback text' }) }, EXAONE_API_KEY: KEY, EXAONE_KEY_EXPIRES: '2020-01-01T00:00:00Z' };
  const list = [{ title: '한국어 제목' }]; await ti(env3, list);
  ok(list[0].title === 'Fallback text' && list[0].ko.title === '한국어 제목', 'Workers AI fallback fills the translation');
}
