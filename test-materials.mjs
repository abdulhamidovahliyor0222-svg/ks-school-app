// Course materials: Canvas files + LearningX weekly documents, signed download links, Telegram send.
// Everything is offline and mocked with SYNTHETIC course/file names (no real data).
import w, { issueSession, signMaterialToken } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
import crypto from 'node:crypto';

let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const BOT = '555:MATTEST';
const env = {
  DB: makeD1(), KV: makeKV(), BOT_TOKEN: BOT, SESSION_SECRET: 'materials-session-secret',
  SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', CRED_KEY: Buffer.from('m'.repeat(32)).toString('base64'),
  APP_ORIGIN: 'https://x.dev', ASSETS: { fetch: () => new Response('asset') }, AI: { run: async () => ({ response: 'x' }) },
};
const A = '71001', B = '71002';
const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString();

// ---- mock upstream ----
let mode = 'ok';
const reqs = []; const tgCalls = []; let moduleHits = 0; let authSeen = '';
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { 'content-type': 'application/json' } });
const canvasList = [
  { id: 9001, display_name: 'Synthetic Syllabus.pdf', filename: 's.pdf', size: 512000, 'content-type': 'application/pdf', url: 'https://canvas.ks.ac.kr/files/9001/download', updated_at: daysAgo(10) },
  { id: 9002, display_name: '강의자료 1주차.pdf', filename: 'korean.pdf', size: 2048, 'content-type': 'application/pdf', url: 'canvas.ks.ac.kr/files/9002/download', updated_at: daysAgo(1) },
  { id: 9003, display_name: 'Synthetic Big Archive.zip', filename: 'big.zip', size: 25 * 1024 * 1024, 'content-type': 'application/zip', url: 'https://canvas.ks.ac.kr/files/9003/download', updated_at: daysAgo(3) },
];
const weeks = [
  { position: 2, title: '2주차', module_items: [
    { content_type: 'attendance_item', title: 'Week 2 handout', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/2', module_item_id: 101, content_data: { week_position: 2, item_content_data: { content_type: 'pdf', file_name: 'Week 2 handout.pdf', total_file_size: 1200000, updated_at: daysAgo(2), view_url: 'econtents.ks.ac.kr/em/11' } } },
    { content_type: 'attendance_item', title: 'Week 2 video lecture', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/3', module_item_id: 102, content_data: { week_position: 2, use_attendance: true, item_content_data: { content_type: 'video', view_url: 'econtents.ks.ac.kr/em/12' } } },
    { content_type: 'attendance_item', title: 'Week 2 everlec lecture', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/6', module_item_id: 104, content_data: { week_position: 2, use_attendance: true, item_content_data: { content_type: 'everlec', view_url: 'econtents.ks.ac.kr/em/15' } } },
    { content_type: 'attendance_item', title: 'Week 2 attended slides', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/7', module_item_id: 105, content_data: { week_position: 2, use_attendance: true, item_content_data: { content_type: 'pdf', file_name: 'Attended slides.pdf', total_file_size: 1000, view_url: 'econtents.ks.ac.kr/em/16' } } },
    { content_type: 'attendance_item', title: 'Week 2 reading link', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/4', module_item_id: 103, content_data: { week_position: 2, item_content_data: { content_type: 'embed', view_url: 'econtents.ks.ac.kr/em/13' } } },
  ] },
  { position: 3, title: '3주차', module_items: [
    { content_type: 'assignment', title: 'Week 3 homework', url: null, module_item_id: 201, content_data: { week_position: 3, due_at: daysAgo(-4), lock_at: daysAgo(-4) } },
    { content_type: 'attendance_item', title: 'Week 3 handout', url: 'canvas.ks.ac.kr/learningx/lti/lecture_attendance/items/view/5', module_item_id: 202, content_data: { week_position: 3, item_content_data: { content_type: 'file', file_name: 'Week 3 handout.pptx', total_file_size: 4096, updated_at: daysAgo(1), view_url: 'econtents.ks.ac.kr/em/14' } } },
  ] },
];
globalThis.fetch = async (u, o = {}) => {
  const s = String(u); reqs.push(s);
  if (s.includes('api.telegram.org')) {
    tgCalls.push({ url: s, body: o.body });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const host = (() => { try { return new URL(s).hostname; } catch { return ''; } })();
  if (host === 'econtents.ks.ac.kr') return H('no', 500);
  if (host === 'evil.example') return H('no', 500);
  if (s.includes('/api/v1/users/self/courses')) return J([{ id: 777, name: 'Synthetic Course' }, { id: 888, name: 'No Files Course' }]);
  if (s.includes('/api/v1/courses/777/files')) return mode === 'nofiles' ? J({ errors: [{ message: 'forbidden' }] }, 401) : J(canvasList);
  if (s.includes('/api/v1/courses/888/files')) return J({ errors: [{ message: 'forbidden' }] }, 401);
  if (/\/api\/v1\/courses\/777$/.test(s)) return J({ id: 777, name: 'Synthetic Course' });
  if (/\/api\/v1\/courses\/888$/.test(s)) return J({ id: 888, name: 'No Files Course' });
  if (/\/api\/v1\/courses\/999$/.test(s) && mode === 'expired') return H('', 302, { location: 'https://canvas.ks.ac.kr/login' });
  if (s.includes('/learningx/api/v1/courses/777/modules')) { moduleHits++; authSeen = (o.headers && (o.headers.authorization || o.headers.Authorization)) || ''; return J(weeks); }
  if (s.includes('/learningx/api/v1/courses/888/modules')) return J([]);
  if (s.includes('/files/9001/download')) return mode === 'evil' ? H('', 302, { location: 'https://evil.example/take' }) : H('', 302, { location: 'https://kr.object.gov-ncloudstorage.com/b/9001' });
  if (s.startsWith('https://kr.object.gov-ncloudstorage.com/')) return new Response('PDFDATA', { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': '7' } });
  if (s.includes('/files/9002/download')) return new Response('KOREAN', { status: 200, headers: { 'content-type': 'application/pdf' } });
  if (s.includes('/files/9003/download')) return new Response('SMALL', { status: 200, headers: { 'content-type': 'application/zip' } });
  return H('');
};
function init(uid) {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'q', user: JSON.stringify({ id: uid, first_name: 'S' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  return p.toString();
}
const session = async uid => (await issueSession(env, new UserStore(env, uid), uid, true)).token;
const call = async (path, { m = 'GET', uid = A, token, b, ia = true } = {}) => {
  const headers = {};
  if (ia) headers['x-init-data'] = init(uid);
  if (token) headers['x-session'] = token;
  const r = await w.fetch(new Request('https://x.dev' + path, { method: m, headers, body: b === undefined ? undefined : JSON.stringify(b) }), env, { waitUntil() { } });
  let body = null; try { body = await r.clone().json(); } catch { }
  return { status: r.status, body, res: r };
};
const jar = JSON.stringify([{ n: 'xn_api_token', v: 'TOKEN', d: 'canvas.ks.ac.kr', p: '/' }, { n: '_normandy_session', v: 'SESS', d: 'canvas.ks.ac.kr', p: '/' }]);

console.log('\n# setup');
const usA = new UserStore(env, A);
await usA.put('eclass:jar', jar, { expirationTtl: 3600 });
const tokA = await session(A);
ok(!!tokA, 'signed-in student A has a session');

console.log('\n# course list');
{
  const r = await call('/private/materials', { token: tokA });
  ok(r.status === 200 && r.body.ok && r.body.courses.length === 2, 'course list comes from the student\'s own Canvas session');
  const b = await call('/private/materials', { uid: B, token: await session(B) });
  ok(b.status === 409 && b.body.reconnect && b.body.error === 'no_session', 'no e-class session -> reconnect error, not an empty list');
}

console.log('\n# weekly parsing + merge');
let listing;
{
  const r = await call('/private/materials?course=777', { token: tokA });
  listing = r.body;
  ok(r.status === 200 && r.body.ok, 'materials for a course loads');
  ok(r.body.course.name === 'Synthetic Course', 'course name is included');
  ok(r.body.weeks[0].week === null && r.body.weeks.map(w => w.title).join('|') === 'Course files|3주차|2주차', 'course files first, then weeks newest first');
  const w2 = r.body.weeks.find(w => w.week === 2), w3 = r.body.weeks.find(w => w.week === 3);
  const handout = w2.items.find(i => i.name === 'Week 2 handout.pdf');
  ok(handout && handout.kind === 'file' && handout.source === 'weekly' && /^https:\/\/econtents\.ks\.ac\.kr\/em\/11$/.test(handout.openUrl), 'weekly file/pdf -> file item with the viewer URL');
  ok(handout && handout.canDownload === false, 'weekly documents are not proxied');
  { const ev = w2.items.find(i => i.name === 'Week 2 everlec lecture'); ok(ev && ev.kind === 'lecture', 'attendance flag inside content_data -> lecture (everlec)');
    const as = w2.items.find(i => /attended slides/i.test(i.name)); ok(as && as.kind === 'lecture' && !as.canDownload, 'a document that counts toward attendance is link-only, never a file'); }
  const video = w2.items.find(i => i.name === 'Week 2 video lecture');
  ok(video && video.kind === 'lecture' && video.canDownload === false, 'attendance lecture -> link-only lecture item');
  const embed = w2.items.find(i => i.name === 'Week 2 reading link');
  ok(embed && embed.kind === 'lecture' && embed.openUrl.includes('/lecture_attendance/'), 'online/video content -> open-in-e-class link');
  ok(!('openUrl' in video) || !/econtents/.test(video.openUrl), 'lecture item never points the app at econtents');
  const asg = w3.items.find(i => i.name === 'Week 3 homework');
  ok(asg && asg.kind === 'assignment' && !asg.openUrl && asg.canDownload === false, 'assignment is link-only and never downloaded');
  ok(w3.current === true, 'current week is marked');
  const ppt = w3.items.find(i => i.name === 'Week 3 handout.pptx');
  ok(ppt && ppt.kind === 'file' && ppt.ext === 'pptx', 'document extension in file_name is enough for a file item');
  const syl = r.body.weeks[0].items.find(i => i.name === 'Synthetic Syllabus.pdf');
  ok(syl && syl.source === 'canvas' && syl.canDownload === true && /^https:\/\/x\.dev\/private\/file\?/.test(syl.openUrl), 'Canvas file gets a short-lived signed URL');
  ok(!reqs.some(u => u.includes('econtents.ks.ac.kr')), 'NO request is ever made to econtents.ks.ac.kr');
  ok(!reqs.some(u => u.includes('/lecture_attendance/')), 'NO request is made to lecture/attendance item URLs');
  ok(authSeen === 'Bearer TOKEN', 'weekly modules are requested with the xn_api_token Bearer');
}

console.log('\n# Canvas 401 means "no Canvas files"');
{
  const r = await call('/private/materials?course=888', { token: tokA });
  ok(r.status === 200 && r.body.ok && r.body.weeks.length === 0, '401 from Files -> empty material list, not an error');
  ok(!r.body.unavailable.includes('canvas'), 'disabled Files is not reported as an unavailable source');
}

console.log('\n# caching');
{
  const before = moduleHits;
  const r = await call('/private/materials?course=777', { token: tokA });
  ok(r.status === 200 && r.body.cached === true && moduleHits === before, 'second load is served from the 30-min cache');
  const f = await call('/private/materials?course=777&refresh=1', { token: tokA });
  ok(f.status === 200 && f.body.cached === false && moduleHits === before + 1, 'refresh=1 forces a reload');
}

console.log('\n# signed download');
let fileUrl;
{
  const it = listing.weeks[0].items.find(x => x.name === 'Synthetic Syllabus.pdf');
  fileUrl = it.openUrl;
  const r = await w.fetch(new Request(fileUrl), env, { waitUntil() { } });
  ok(r.status === 200, 'valid signed token downloads without initData/session headers');
  ok(r.headers.get('content-type') === 'application/pdf', 'Content-Type comes from upstream');
  ok(/cache-control/.test([...r.headers.keys()].join(',')) && r.headers.get('cache-control') === 'private, no-store', 'Cache-Control is private, no-store');
  ok((await r.text()) === 'PDFDATA', 'body is streamed through');
  ok(reqs.some(u => u.startsWith('https://kr.object.gov-ncloudstorage.com/')), 'the ncloud storage redirect is followed server-side');
}
{
  const u = new URL(fileUrl);
  const uid = u.searchParams.get('u'), course = u.searchParams.get('course'), id = u.searchParams.get('id'), t = u.searchParams.get('t');
  const expired = await signMaterialToken(env, uid, course, id, Date.now() - 1000);
  const r1 = await w.fetch(new Request('https://x.dev/private/file?course=' + course + '&id=' + id + '&u=' + uid + '&t=' + encodeURIComponent(expired)), env, { waitUntil() { } });
  ok(r1.status === 403, 'expired token -> 403');
  const r2 = await w.fetch(new Request('https://x.dev/private/file?course=' + course + '&id=' + id + '&u=' + B + '&t=' + encodeURIComponent(t)), env, { waitUntil() { } });
  ok(r2.status === 403, 'token for another uid -> 403');
  const r3 = await w.fetch(new Request('https://x.dev/private/file?course=' + course + '&id=9002&u=' + uid + '&t=' + encodeURIComponent(t)), env, { waitUntil() { } });
  ok(r3.status === 403, 'token for another file -> 403');
  const r4 = await w.fetch(new Request('https://x.dev/private/file?course=777&id=9002&u=' + A + '&t=' + encodeURIComponent(await signMaterialToken(env, A, '777', '9002'))), env, { waitUntil() { } });
  ok(r4.status === 200, 'fresh token for the Korean-named file works');
  ok(/filename\*=UTF-8''%EA%B0%95/.test(r4.headers.get('content-disposition') || ''), 'Content-Disposition carries the RFC 5987 Korean file name');
  ok(await r4.text() === 'KOREAN', 'Korean-named file body is intact');
}

console.log('\n# redirect host allowlist');
{
  mode = 'evil';
  const r = await w.fetch(new Request(fileUrl), env, { waitUntil() { } });
  ok(r.status === 400, 'redirect to a foreign host is refused');
  ok(!reqs.some(u => u.includes('evil.example')), 'the foreign host is never contacted');
  mode = 'ok';
}

console.log('\n# send to Telegram');
{
  const before = tgCalls.length;
  const r = await call('/private/file/send', { m: 'POST', token: tokA, b: { course: '777', id: '9002' } });
  ok(r.status === 200 && r.body.ok && tgCalls.length === before + 1, 'sendDocument is called once');
  const form = tgCalls[tgCalls.length - 1].body;
  ok(form && form.get('chat_id') === A, 'the document only goes to the requesting uid');
  ok(/Synthetic Course/.test(form.get('caption')) && /강의자료/.test(form.get('caption')), 'caption is "<course> · <file name>"');
  const doc = form.get('document');
  ok(doc && /강의자료 1주차\.pdf/.test(doc.name || ''), 'the uploaded document keeps the Korean file name');
}
{
  const before = tgCalls.length;
  const r = await call('/private/file/send', { m: 'POST', token: tokA, b: { course: '777', id: '9003' } });
  ok(r.status === 413 && r.body.error === 'too_large', 'files over 20 MB are refused');
  ok(tgCalls.length === before, 'nothing is sent for an oversized file');
}
{
  const hour = 'filesend:' + Math.floor(Date.now() / 3600e3);
  await usA.put(hour, '9');
  const one = await call('/private/file/send', { m: 'POST', token: tokA, b: { course: '777', id: '9002' } });
  const two = await call('/private/file/send', { m: 'POST', token: tokA, b: { course: '777', id: '9002' } });
  ok(one.status === 200 && two.status === 429 && two.body.error === 'rate_limited', '10 sends per hour, then rate_limited');
}

console.log('\n# expired session');
{
  await usA.put('eclass:jar', jar, { expirationTtl: 3600 });
  mode = 'expired';
  const r = await call('/private/materials?course=999', { token: tokA });
  ok(r.status === 409 && r.body.reconnect === true && r.body.error === 'expired', 'expired Canvas session -> the same reconnect error the feed uses');
  ok((await new UserStore(env, A).get('eclass:jar')) === null, 'the dead session is dropped');
  mode = 'ok';
}

console.log(`\n${fails ? 'FAILED' : 'PASSED'}: ${fails} failure(s)`);

// Every tap handler of the form `if (t.dataset.x)` must be reachable: its [data-x] has to be in the click router's closest() list.
{ const fs = await import('node:fs'); const src = fs.readFileSync(new URL('./public/app.js', import.meta.url), 'utf8');
  const m = /const t = e\.target\.closest\('([^']+)'\)/.exec(src); ok(!!m, 'click router selector found');
  const sel = new Set(((m && m[1]) || '').split(',').map(x => x.trim()));
  const kebab = n => 'data-' + n.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  const used = [...new Set([...src.matchAll(/if \(t\.dataset\.([A-Za-z0-9]+)\)/g)].map(x => x[1]))];
  const missing = used.filter(n => !sel.has('[' + kebab(n) + ']'));
  ok(missing.length === 0, 'every t.dataset.* tap handler is routed (missing: ' + missing.join(', ') + ')'); }
