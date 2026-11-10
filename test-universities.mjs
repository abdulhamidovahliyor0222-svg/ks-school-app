// University catalog, picker/waitlist, login guard, /start language, and stickers.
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

ok(UNIVERSITIES.length >= 60 && UNIVERSITIES.length <= 90, 'catalog has about 60–80 universities (' + UNIVERSITIES.length + ')');
ok(UNIVERSITIES.length === universitiesPublic().length, 'public catalog matches internal list');
ok(UNIVERSITIES.filter(u => u.ready).map(u => u.id).join() === 'ks', 'only Kyungsung (ks) is ready');
ok(isUniversityReady('ks') && !isUniversityReady('pnu') && !isUniversityReady(''), 'isUniversityReady allows only ks');
ok(getUniversity('ks').adapter === 'ks' && getUniversity('pnu').adapter == null, 'only ks has a login adapter');
ok(REGION_ORDER[0] === 'busan' && REGION_ORDER[1] === 'gyeongnam', 'Busan-area regions are listed first');

{
  const [st, body] = await call('/api/universities', { uid: A });
  ok(st === 200 && Array.isArray(body.universities) && body.universities.length === UNIVERSITIES.length, 'GET /api/universities returns the catalog');
  ok(body.regions[0] === 'busan', 'API regions start with Busan');
  ok(body.universities.filter(u => u.ready).length === 1 && body.universities.find(u => u.ready).id === 'ks', 'API flags only ks as ready');
}

{
  await consent(A);
  const [st, body] = await call('/api/login', { m: 'POST', uid: A, b: { id: 'a202300001', password: 'nope' } });
  ok(st === 400 && body && body.error === 'university_not_ready', 'login is blocked until a ready university is chosen');
  const [ms, me] = await call('/api/me', { uid: A });
  ok(ms === 200 && (me.university == null), 'coming-soon / unpicked users are not assigned a university');
}

{
  const [bad] = await call('/api/university', { m: 'POST', uid: A, b: { id: 'no-such-school' } });
  ok(bad === 404, 'unknown university id is 404');
  const [soon, soonBody] = await call('/api/university', { m: 'POST', uid: A, b: { id: 'pnu' } });
  ok(soon === 400 && soonBody.error === 'not_ready', 'coming-soon schools cannot be selected as the sign-in university');
  const [meSt, me] = await call('/api/me', { uid: A });
  ok(meSt === 200 && me.university == null, 'notify-path / failed pick does not trap the user off the picker');
  const [okSt, okBody] = await call('/api/university', { m: 'POST', uid: A, b: { id: 'ks' } });
  ok(okSt === 200 && okBody.university && okBody.university.id === 'ks' && okBody.university.ready, 'ready school (ks) can be selected');
}

{
  const [n1, b1] = await call('/api/university/notify', { m: 'POST', uid: B, b: { id: 'pnu' } });
  await call('/api/university/notify', { m: 'POST', uid: B, b: { id: 'pnu' } });
  await call('/api/university/notify', { m: 'POST', uid: C, b: { id: 'pnu' } });
  await call('/api/university/notify', { m: 'POST', uid: C, b: { id: 'snu' } });
  const [readyN, readyB] = await call('/api/university/notify', { m: 'POST', uid: B, b: { id: 'ks' } });
  ok(n1 === 200 && b1.notified && b1.university.id === 'pnu', 'notify-me stores a waitlist row for a coming-soon school');
  ok(readyN === 400 && readyB.error === 'already_ready', 'cannot join the waitlist for a school that is already ready');
  const [ws, wait] = await call('/admin/waitlist', { h: { authorization: 'Bearer ' + env.PUSH_TOKEN }, init: null });
  ok(ws === 200 && wait.total === 3, 'admin waitlist reports 3 unique (uid, school) rows (total ' + (wait && wait.total) + ')');
  const pnu = (wait.schools || []).find(s => s.id === 'pnu');
  ok(pnu && pnu.waiting === 2, 'Pusan National has two waiters');
  const raw = JSON.stringify(wait);
  ok(!raw.includes(B) && !raw.includes(C) && !/600[123]/.test(raw), 'admin waitlist never includes Telegram user ids');
}

{
  const start = async (from) => {
    mock.notif.length = 0;
    const [st] = await call('/tg/webhook', {
      m: 'POST', init: null,
      h: { 'x-telegram-bot-api-secret-token': 'tgsecret', 'content-type': 'application/json' },
      b: { message: { chat: { id: from.id, type: 'private' }, from, text: '/start' } },
    });
    return st;
  };
  ok((await start({ id: 7001, first_name: 'A', language_code: 'ru' })) === 200, 'ru /start accepted');
  const ruPhoto = mock.notif.find(x => x.photo || x.caption);
  const ruSticker = mock.notif.find(x => x.sticker);
  ok(ruPhoto && String(ruPhoto.caption || '').includes(t('bot.start', {}, 'ru').slice(0, 40)), 'ru /start caption is Russian');
  ok(/Открыть приложение/.test(JSON.stringify(ruPhoto.reply_markup || {})), 'ru /start button is Russian');
  ok(ruSticker && /stickers\/waving_hand\.webp/.test(String(ruSticker.sticker || '')), 'ru /start sends one welcome sticker');
  ok((await start({ id: 7002, first_name: 'B', language_code: 'uz' })) === 200, 'uz /start accepted');
  const uzPhoto = mock.notif.find(x => x.photo || x.caption);
  ok(uzPhoto && String(uzPhoto.caption || '').includes(t('bot.start', {}, 'uz').slice(0, 40)), 'uz /start caption is Uzbek');
  ok(/Ilovani ochish/.test(JSON.stringify(uzPhoto.reply_markup || {})), 'uz /start button is Uzbek');
  ok((await start({ id: 7003, first_name: 'C' })) === 200, 'default /start accepted');
  const enPhoto = mock.notif.find(x => x.photo || x.caption);
  ok(enPhoto && /Hey! Welcome to/.test(enPhoto.caption || '') && /Open app/.test(JSON.stringify(enPhoto.reply_markup || {})), 'missing language_code falls back to English');
}

console.log(process.exitCode ? 'FAILED' : 'OK');
