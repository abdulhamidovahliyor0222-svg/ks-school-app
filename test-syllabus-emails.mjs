// Offline tests: professor emails from Canvas syllabi / announcements, name matching, and the shared staff directory.
// Canvas is mocked; no real credentials or network calls.
import w, { continueEclass, issueSession } from './worker.js';
import { canvasSyllabusEmails, Jar } from './ks.js';
import { UserStore, touchUser } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
import crypto from 'node:crypto';

const BOT = '123:TESTTOKEN';
const CRED_KEY = Buffer.from('k'.repeat(32)).toString('base64');
const A = '1001', B = '1002';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };

const syllabus = {
  5: '<p>Office 9-301. Email: <b>minjun.kim&#64;ks.ac.kr</b> (also minjun.kim@ks.ac.kr)</p>',
  6: '<p>Prof. Lee Sena: sena.lee [at] ks.ac.kr</p><p>Prof. Park Jisoo: jisoo.park (at) ks.ac.kr</p><p>TA Hong Gildong: hong.gildong at ks.ac.kr</p><p>Office: office@ks.ac.kr · noreply@ks.ac.kr · do-not-reply@ks.ac.kr · logo@ks.ac.kr.png · hi@example.com</p>',
  7: '',
};
const teachers = {
  5: [{ id: 11, name: 'Kim Minjun' }],
  6: [{ id: 21, name: 'Lee Sena' }, { id: 22, name: 'Park Jisoo' }],
  7: [{ id: 31, name: 'Choi Jinwoo' }],
};
const announcements = [
  { id: 301, title: 'Week 3', context_code: 'course_7', posted_at: '2026-11-10T00:00:00Z', message: '<p>Email me: choi.jinwoo at ks.ac.kr</p><p>noreply@ks.ac.kr</p>' },
];

let mode = 'ok';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url) => {
  url = String(url);
  if (url.includes('api.telegram.org')) return json({ ok: true, result: {} });
  if (!url.includes('/api/v1/')) return new Response('', { status: 404 });
  if (mode === 'expired') return new Response('', { status: 401 });
  if (mode === 'server') return new Response('', { status: 500 });
  const id = (/courses\/(\d+)/.exec(url) || [])[1];
  if (/\/courses\/\d+\?include\[\]=syllabus_body/.test(url)) return json({ id: +id, syllabus_body: syllabus[id] || '' });
  if (url.includes('/users') && url.includes('enrollment_type')) return json(teachers[id] || []);
  if (url.includes('/assignments')) return json([]);
  if (url.includes('/announcements')) return json(announcements);
  return json({});
};

// ---- 1. extraction ----
console.log('\n# extractor');
{
  const got = await canvasSyllabusEmails(new Jar(), { id: 5 });
  ok(got.length === 1 && got[0].email === 'minjun.kim@ks.ac.kr', 'decodes &#64; and dedupes the same address');
  ok(got[0].context.length <= 80, 'context is capped at 80 chars');
  const six = await canvasSyllabusEmails(new Jar(), { id: 6 });
  const emails = six.map(e => e.email);
  ok(emails.includes('sena.lee@ks.ac.kr'), '[at] is decoded');
  ok(emails.includes('jisoo.park@ks.ac.kr'), '(at) is decoded');
  ok(emails.includes('hong.gildong@ks.ac.kr'), '" at " is decoded');
  ok(emails.includes('office@ks.ac.kr'), 'a normal staff address is kept');
  ok(!emails.some(e => /noreply|no-reply|do-not-reply/.test(e)), 'noreply / no-reply / do-not-reply are filtered');
  ok(!emails.some(e => /example\.com|\.png$/.test(e)), 'example.com and image file names are filtered');
  ok(new Set(emails).size === emails.length, 'addresses are deduped');
  mode = 'expired';
  let err = null;
  try { await canvasSyllabusEmails(new Jar(), { id: 5 }); } catch (e) { err = e; }
  ok(err && err.expired === true, 'an expired Canvas session throws (e.expired)');
  mode = 'server';
  ok((await canvasSyllabusEmails(new Jar(), { id: 5 })).length === 0, 'any other Canvas error returns []');
  mode = 'ok';
}

// ---- 2. A's sync fills items + directory ----
const env = {
  DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'session-secret-test', SID_HASH_KEY: 'sid-hash-key-for-tests',
  PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY, PUSH_TOKEN: 'p'.repeat(40), PRIVATE_PUSH_TOKEN: 'q'.repeat(40),
  TG_WEBHOOK_SECRET: 'tgsecret', APP_ORIGIN: 'https://x.dev',
  ASSETS: { fetch: () => new Response('asset') }, AI: { run: async () => ({ response: 'translated' }) },
};
const mkInit = (uid, age = 0) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'q1', user: JSON.stringify({ id: uid, first_name: 'Student' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  return p.toString();
};
const api = async (path, uid, token) => {
  const headers = { 'x-init-data': mkInit(uid) };
  if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { headers }), env, { waitUntil() { } });
  return [r.status, await r.json().catch(() => null)];
};
const sessionFor = async (e, uid) => (await issueSession(e, new UserStore(e, uid), uid, true)).token;

console.log('\n# A sync');
{
  await touchUser(env, A, { university_id: 'ks' });
  const usA = new UserStore(env, A);
  await usA.put('contacts', JSON.stringify([{ id: 'c1', name: 'Lee Sena', email: 'sena.private@gmail.com', role: 'Professor', course: 'Linear Algebra' }]));
  await usA.put('eclass:jar', JSON.stringify([{ n: '_normandy_session', v: 'SESS', d: 'canvas.ks.ac.kr', p: '/' }]), { expirationTtl: 3600 });
  await usA.put('eclass:flow', JSON.stringify({ stage: 'assign', cursor: 0, tries: 0, courses: [
    { id: 5, name: 'Data Structures' }, { id: 6, name: 'Linear Algebra' }, { id: 7, name: 'Software Studio' },
  ] }), { expirationTtl: 3600 });
  let r; let steps = 0;
  do { r = await continueEclass(env, usA, A, 'https://x.dev'); steps++; } while (r.continue && !r.busy && steps < 8);
  ok(r.done === true, 'e-class sync flow reaches the end in ' + steps + ' steps');

  const items = (await usA.get('items:eclass', 'json')) || [];
  const ins = name => items.find(i => i.type === 'instructor' && i.professor === name);
  const one = ins('Kim Minjun');
  ok(one && one.email === 'minjun.kim@ks.ac.kr' && one.emailSource === 'syllabus', 'one instructor + one syllabus address -> assigned');
  const park = ins('Park Jisoo');
  ok(park && park.email === 'jisoo.park@ks.ac.kr' && park.emailSource === 'syllabus', 'two instructors -> name-matched address assigned');
  const lee = ins('Lee Sena');
  ok(lee && !lee.email, "the hand-saved email is not replaced by the sync's match");
  const choi = ins('Choi Jinwoo');
  ok(choi && choi.email === 'choi.jinwoo@ks.ac.kr' && choi.emailSource === 'announcement', 'announcement body address is attached');
  const saved = (await usA.get('contacts', 'json')) || [];
  ok(saved.find(c => c.name === 'Lee Sena').email === 'sena.private@gmail.com', 'hand-saved Contacts email still wins');

  const rows = env.DB.raw.prepare('SELECT * FROM prof_emails').all();
  ok(rows.some(x => x.email === 'minjun.kim@ks.ac.kr'), 'syllabus address enters the shared directory');
  ok(rows.some(x => x.email === 'jisoo.park@ks.ac.kr'), 'name-matched address enters the shared directory');
  ok(rows.some(x => x.email === 'choi.jinwoo@ks.ac.kr'), 'university-domain announcement address enters the shared directory');
  ok(!rows.some(x => x.email === 'sena.private@gmail.com'), "A's hand-saved address is never written to the shared table");
  const cols = env.DB.raw.prepare('PRAGMA table_info(prof_emails)').all().map(c => c.name);
  ok(!cols.some(c => /uid|telegram|user|course/i.test(c)), 'prof_emails has no student id, Telegram id or course column');
  ok(!JSON.stringify(rows).includes(A), 'no Telegram id stored in the directory rows');
}

// ---- 3. student B gets it without e-class ----
console.log('\n# student B directory lookup');
{
  await touchUser(env, B, { university_id: 'ks' });
  const usB = new UserStore(env, B);
  await usB.put('items:portal', JSON.stringify([
    { tab: 'portal', type: 'timetable', title: 'Data Structures', course: 'Data Structures', professor: 'Prof. Kim Minjun', day: 'Mon', start: '10:30', end: '11:45', room: '9-301', id: 'tt|Mon|C1', ts: Date.now() },
  ]));
  await usB.put('contacts', JSON.stringify([{ id: 'b1', name: 'Kim Minjun', email: '', role: 'Professor', course: 'Data Structures' }]));

  const [st, feed] = await api('/api/feed', B, await sessionFor(env, B));
  ok(st === 200, '/api/feed succeeds for B without e-class');
  const tt = feed.items.portal.find(i => i.type === 'timetable');
  ok(tt && tt.email === 'minjun.kim@ks.ac.kr' && tt.emailSource === 'directory', 'B gets the email found by A in /api/feed');
  ok(!JSON.stringify(feed).includes('sena.private@gmail.com'), "B never receives A's private hand-saved email");

  const [cst, cr] = await api('/api/contacts', B, await sessionFor(env, B));
  ok(cst === 200 && cr.contacts[0].email === 'minjun.kim@ks.ac.kr' && cr.contacts[0].emailSource === 'directory', '/api/contacts fills a missing professor email from the directory');
}

// ---- 4. missing table is tolerated ----
console.log('\n# pre-migration tolerance');
{
  const db = makeD1(); db.raw.exec('DROP TABLE prof_emails');
  const env2 = { ...env, DB: db };
  await touchUser(env2, B, { university_id: 'ks' });
  await new UserStore(env2, B).put('items:portal', JSON.stringify([{ tab: 'portal', type: 'timetable', title: 'Data Structures', course: 'Data Structures', professor: 'Prof. Kim Minjun', id: 'tt|Mon|C1' }]));
  const r = await w.fetch(new Request('https://x.dev/api/feed', { headers: { 'x-init-data': mkInit(B), 'x-session': await sessionFor(env2, B) } }), env2, { waitUntil() { } });
  ok(r.status === 200, '/api/feed does not crash when prof_emails has not been migrated yet');
}

console.log('\n' + (fails ? fails + ' FAILED' : 'all syllabus-email checks passed'));

// Allen review: plain " at " in prose must not invent addresses
{
  const { extractEmails } = await import('./ks.js');
  const r = extractEmails('Office hours: meet at room 301 at 3pm. Contact: hong at ks.ac.kr or lee [at] kyungsung.ac.kr');
  const got = r.map(x => x.email).sort().join(',');
  if (got !== 'hong@ks.ac.kr,lee@kyungsung.ac.kr') { console.log('FAIL prose " at " handling, got: ' + got); process.exitCode = 1; }
  else console.log('PASS prose " at " never becomes an address; "x at domain.tld" still does');
}
