import w, { runPrivateSync } from './worker.js';
import { parseTimetable, parseGrades, parseAttendance, parseSportalBoard, Jar, decodeBody } from './ks.js';
import crypto from 'node:crypto';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// parsers
const grid = `<table><tr><th>TIME</th><th>MON</th><th>TUE</th><th>WED</th><th>THU</th><th>FRI</th></tr><tr><td>04<br>11:00-11:50</td><td></td><td>History of Photography<br>(YP812001)<br>이론+실습<br>Niall Ruddy<br>Bldg.30 #402</td><td></td><td></td><td></td></tr><tr><td>05<br>12:00-12:50</td><td></td><td>History of Photography<br>(YP812001)<br>이론+실습<br>Niall Ruddy<br>Bldg.30 #402</td><td></td><td></td><td></td></tr></table>`;
const tt = parseTimetable(grid); ok(tt.length === 1 && tt[0].day === 'Tue' && tt[0].start === '11:00' && tt[0].end === '12:50' && tt[0].room === 'Bldg.30 #402' && tt[0].professor === 'Niall Ruddy', 'real-format grid timetable merged');
ok(parseAttendance(`<table><tr><td>2026</td><td>2</td><td>OA212004</td><td>HRM</td><td>3</td><td>전공</td><td>X</td><td>25</td><td>1</td><td>0</td><td>1</td></tr></table>`)[0].status === 'present 25 · late 1 · left early 0 · absent 1', 'attendance real rows');
const list = `<table><tr><th>과목코드</th><th>교과목명</th><th>학점</th><th>담당교수</th><th>강의시간</th><th>강의실</th></tr><tr><td>C1</td><td>운영체제</td><td>3</td><td>김교수</td><td>월1-2</td><td>A101</td></tr></table>`;
ok(parseTimetable(list)[0].professor === '김교수', 'list timetable');
ok(parseGrades(`<table><tr><th>년도</th><th>교과목명</th><th>학점</th><th>등급</th><th>평점</th></tr><tr><td>2026-1</td><td>운영체제</td><td>3</td><td>A+</td><td>4.5</td></tr></table>`)[0].score === 'A+ · 4.5', 'grades');
ok(parseAttendance(`<table><tr><th>교과목명</th><th>출석</th><th>결석</th><th>지각</th></tr><tr><td>운영체제</td><td>10</td><td>1</td><td>0</td></tr></table>`)[0].status.includes('absent 1'), 'attendance');
ok(parseSportalBoard(`<a href='?mCode=MN026-031&mode=view&mgr_seq=1&board_seq=99'>공지 <b>A</b></a></td><td class="date">2026.11.01</td>`)[0].id === 'sp|99', 'sportal board');
const j = new Jar(); j.set('bandi.ks.ac.kr', 'a=1; Domain=.ks.ac.kr; Path=/'); j.set('portal.ks.ac.kr', 'b=2; Path=/');
ok(j.header('https://apps.ks.ac.kr/x') === 'a=1' && j.header('https://portal.ks.ac.kr/') === 'a=1; b=2', 'cookie jar domains');
ok(decodeBody(new Uint8Array([0xbf, 0xf9]), 'text/html; charset=euc-kr') === '월', 'euc-kr decode');
// full chain with mocked portal
const kv = new Map(); const KV = { get: async (k, t) => { const v = kv.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => kv.set(k, v), delete: async k => kv.delete(k) };
const env = { KV, BOT_TOKEN: '1:T', ALLOWED_USER_ID: '42', PRIVATE_PUSH_TOKEN: 'q'.repeat(40), KS_PORTAL_PASSWORD: 'pw', ASSETS: { fetch: () => new Response('') } };
let calls = []; let reject = false;
globalThis.fetch = async (u, o) => { u = String(u); calls.push(u); const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
  if (u.endsWith('/user/login.do')) { ok(/userPass=(pw|new)/.test(o.body), 'password sent only in login POST'); return reject ? H('fail', 200) : H('', 302, { location: 'https://bandi.ks.ac.kr/sso/apply/sid?x=1', 'set-cookie': 'JSESSIONID=p1; Path=/' }); }
  if (u.includes('bandi.ks.ac.kr')) return H('', 302, { location: 'http://portal.ks.ac.kr/sso/agentProc.jsp', 'set-cookie': 'kssso=z; Domain=.ks.ac.kr; Path=/' });
  if (u.includes('agentProc.jsp')) { ok(u.startsWith('https://'), 'agentProc via https'); return H("var sKey = encodeURIComponent('ab+/=');"); }
  if (u.includes('SSOwebagent_v2') || u.includes('sso_processing')) { ok(u.includes('KSINFO=ab%252B%252F%253D'), 'KSINFO double-encoded ' + u.split('/')[2]); return H('{}'); }
  if (u.includes('KsuMenuServlet')) { ok(o.headers.referer === 'https://apps.ks.ac.kr/ksu/', 'menu referer'); return H('<a href="https://sugang.ks.ac.kr/sug/sug.Sug0026q.do?cmd=portal&tname=00058">'); }
  if (u.includes('Sug0026q')) { if (o.method === 'GET') ok(o.headers.referer.includes('KsuMenuServlet') && o.headers.cookie.includes('kssso=z'), 'timetable w/ menu referer + sso cookie'); return H(list); }
  if (u.includes('Sug0051q')) return H(`<table><tr><th>교과목명</th><th>등급</th></tr><tr><td>운영체제</td><td>A</td></tr></table>`);
  if (u.includes('person_chulgyeol')) return H(`<table><tr><th>교과목명</th><th>출석</th><th>결석</th></tr><tr><td>운영체제</td><td>9</td><td>0</td></tr></table>`);
  if (u.includes('MN146')) return H(`<a href='?mCode=MN026-031&mode=view&mgr_seq=1&board_seq=7'>공지</a></td><td class="date">2026.11.01</td>`);
  if (u.includes('customs/sso/portal.php')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/extLogin/LMS1_Connect.jsp' });
  if (u.includes('LMS1_Connect')) return H(`<form method="post" id="lmsGo" action="https://econtents.ks.ac.kr/index.php"><input type="hidden" name="pam1" value="a1"></form><script>document.getElementById("lmsGo").submit();</script>`);
  if (u.includes('econtents.ks.ac.kr/index.php')) { ok(o.method === 'POST' && o.body.includes('pam1=a1'), 'auto-submit form'); return H('<script>let url = "https://canvas.ks.ac.kr/learningx/google2fa/callback?result=R1";</script>'); }
  if (u.includes('google2fa/callback')) return H('<title>Google OTP authentication</title><div id="root" data-user_login="2023" data-result="R1" data-catalog_url="https://eclass.ks.ac.kr" data-from="cc">', 200, { 'set-cookie': 'xn_api_token=TK; Path=/' });
  if (u.includes('google2fa/authenticate')) { ok(o.headers.authorization === 'Bearer TK' && o.body.includes('one_time_password=123456'), 'otp submit w/ bearer'); return new Response(null, { status: 204 }); }
  if (u.includes('google2fa/login/callback')) return H('', 302, { location: 'https://canvas.ks.ac.kr/', 'set-cookie': '_normandy_session=S; Path=/' });
  if (u.endsWith('/api/v1/users/self')) return globalThis.__lost && !globalThis.__relogged ? H('{}', 401) : H('{"id":1}');
  if (globalThis.__lost && u.includes('eclass.ks.ac.kr/redirect/lms')) return H('', 302, { location: globalThis.__relogged ? 'https://canvas.ks.ac.kr/' : 'https://portal.ks.ac.kr/logout.do' });
  if (globalThis.__lost && u.endsWith('/logout.do')) return H('', 302, { location: 'https://portal.ks.ac.kr/login.do' });
  if (u === 'https://canvas.ks.ac.kr/') return H('<html>dashboard</html>');
  if (u.includes('/api/v1/users/self/courses')) return H('while(1);[{"id":5,"name":"OS","enrollments":[{"computed_current_score":91}]}]');
  if (u.includes('/assignments')) return H(JSON.stringify([{ id: 1, name: 'HW1', due_at: new Date(Date.now() + 864e5).toISOString(), html_url: 'https://canvas.ks.ac.kr/a/1' }]));
  if (u.includes('/announcements')) return H('[{"id":3,"title":"Midterm","context_code":"course_5","posted_at":"2026-11-01T00:00:00Z","message":"<p>hi</p>"}]');
  return H('', 404); };
let r = await runPrivateSync(env, 'https://x.dev', 'app');
ok(r.status === 'otp_needed' && r.portal.items === 4, 'portal synced, otp needed ' + JSON.stringify(r).slice(0, 200));
ok(JSON.parse(kv.get('items:portal')).some(i => i.type === 'timetable'), 'portal items stored');
r = await runPrivateSync(env, 'https://x.dev', 'n8n'); ok(r.skipped && !r.throttled, 'admin run never breaks a pending OTP');
r = await runPrivateSync(env, 'https://x.dev', 'app'); ok(r.throttled, '30 min throttle for user');
{ // admin run must not consume the user's gate; user tap afterwards prompts for the OTP
  const st0 = JSON.parse(kv.get('state')); const save = st0.privateSync; st0.privateSync = { status: 'ok', lastRunAt: null };
  kv.set('state', JSON.stringify(st0)); kv.delete('eclass:pending');
  const a = await runPrivateSync(env, 'https://x.dev', 'n8n'); ok(a.ok && a.eclass && a.eclass.skipped, 'admin run ok, e-class skipped');
  ok(!JSON.parse(kv.get('state')).privateSync.userRunAt, 'admin run leaves user gate untouched');
  const u = await runPrivateSync(env, 'https://x.dev', 'app'); ok(u.status === 'otp_needed' && !u.throttled, 'user tap right after admin run → OTP prompt ' + JSON.stringify(u).slice(0, 120));
  // gate blocked + e-class not connected → connect-only run allowed once per 10 min
  const st1 = JSON.parse(kv.get('state')); st1.privateSync.status = 'otp_expired'; kv.set('state', JSON.stringify(st1)); kv.delete('eclass:jar');
  const c = await runPrivateSync(env, 'https://x.dev', 'app'); ok(c.status === 'otp_needed' && !c.throttled, 'Connect e-class allowed inside user gate');
  const st2 = JSON.parse(kv.get('state')); st2.privateSync.status = 'otp_expired'; kv.set('state', JSON.stringify(st2));
  const c2 = await runPrivateSync(env, 'https://x.dev', 'app'); ok(c2.throttled, 'Connect e-class limited to once per 10 min');
  const st3 = JSON.parse(kv.get('state')); st3.privateSync = save; kv.set('state', JSON.stringify(st3));
}
const BOT = env.BOT_TOKEN; const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 42, first_name: 'Ali' }) }); const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n'); p.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(BOT).digest()).update(dcs).digest('hex'));
const otp = b => w.fetch(new Request('https://x.dev/private/otp', { method: 'POST', headers: { 'x-init-data': p.toString() }, body: JSON.stringify(b) }), env, { waitUntil() {} }).then(r => r.json());
ok((await otp({ code: '12' })).ok === false, 'bad code format rejected');
// subrequest counter: every worker invocation must stay under 45 fetches (free plan hard limit 50)
const inv = async f => { const n0 = calls.length; const r = await f(); return [r, calls.length - n0]; };
const cont = () => w.fetch(new Request('https://x.dev/api/sync/continue', { method: 'POST', headers: { 'x-init-data': p.toString(), 'x-session': globalThis.__sess || '' } }), env, { waitUntil() {} }).then(r => r.json());
const drive = async () => { let r, n, max = 0, steps = 0; do { [r, n] = await inv(() => import('./worker.js').then(m => m.continueEclass(env, 'https://x.dev'))); max = Math.max(max, n); steps++; } while (r.continue && steps < 15); return { r, max, steps }; };
let [o, on] = await inv(() => otp({ code: '123456' })); ok(o.ok && o.continue, 'otp only finishes auth, returns continue ' + JSON.stringify(o).slice(0, 150)); ok(on < 45, 'otp invocation subrequests ' + on + ' < 45');
ok(!kv.has('items:eclass'), 'no e-class data fetched inside the OTP invocation');
{ const d = await drive(); ok(d.r.done && d.max < 45, 'continue steps done in ' + d.steps + ', max ' + d.max + ' subrequests/step'); }
ok(JSON.parse(kv.get('items:eclass')).length === 3 && kv.has('eclass:jar'), 'eclass items + session saved');
// 14:32 replay: post-OTP chain bounces into portal logout/login loop -> stop, re-login portal in its own step, then Canvas
{ const st = JSON.parse(kv.get('state')); kv.set('eclass:pending', JSON.stringify({ result: 'R1', user_login: '2023', catalog_url: 'https://eclass.ks.ac.kr', from: 'cc', jar: [{ d: 'canvas.ks.ac.kr', n: 'xn_api_token', v: 'TK', p: '/' }] })); kv.delete('eclass:jar');
  globalThis.__lost = true; globalThis.__relogged = false;
  const realFetch = globalThis.fetch; globalThis.fetch = async (u, o2) => { if (String(u).endsWith('/user/login.do')) globalThis.__relogged = true; if (String(u).includes('google2fa/login/callback') && globalThis.__lost && !globalThis.__relogged) { calls.push(String(u)); return new Response('', { status: 302, headers: { location: 'https://portal.ks.ac.kr/logout.do' } }); } if (String(u).includes('regEpki') || String(u).endsWith('/login.do') && !String(u).includes('/user/')) { calls.push(String(u)); return new Response('<form method=post action="/user/regEpki.do"></form>', { status: 200, headers: { 'content-type': 'text/html' } }); } return realFetch(u, o2); };
  const [o2, n2] = await inv(() => otp({ code: '123456' })); ok(o2.ok && o2.continue && n2 < 10, 'portal-lost chain stops fast (' + n2 + ' fetches)');
  const d = await drive(); ok(d.r.done && d.max < 45 && globalThis.__relogged, 'portal re-login + Canvas in separate steps, max ' + d.max + ' ' + JSON.stringify(d.r).slice(0, 120));
  globalThis.fetch = realFetch; globalThis.__lost = false; void st; }
// budget guard: a Jar refuses the 41st fetch
{ const { Jar: J, req: rq } = await import('./ks.js'); const jj = new J([], 3); let err; try { for (let i = 0; i < 5; i++) await rq(jj, 'https://canvas.ks.ac.kr/x'); } catch (e) { err = e; } ok(err && err.budget && jj.n === 4, 'jar budget throws before exceeding limit'); }
// lockout guard
kv.clear(); reject = true; r = await runPrivateSync(env, 'https://x.dev', 'n8n'); ok(r.status === 'login_blocked', 'rejected login -> blocked');
const n = calls.length; kv.set('state', JSON.stringify({ ...JSON.parse(kv.get('state')), privateSync: { lastRunAt: null } }));
r = await runPrivateSync(env, 'https://x.dev', 'n8n'); ok(r.status === 'login_blocked' && calls.length === n, 'no retry with same password');
env.KS_PORTAL_PASSWORD = 'new'; reject = false; r = await runPrivateSync(env, 'https://x.dev', 'n8n'); ok(r.status === 'ok', 'new password unblocks; n8n skips otp');
delete env.KS_PORTAL_PASSWORD; kv.clear(); ok((await runPrivateSync(env, 'x', 'app')).status === 'needs_password', 'needs_password');

// e-class google2fa callback page opens Canvas session via hidden iframe (learningx/login/from_cc)
{
  const { iframeLogin } = await import('./ks.js');
  const html = `<script>var iframe=document.createElement('iframe');iframe.onload=function(){window.location.href = "https://eclass.ks.ac.kr"}
iframe.src="https://canvas.ks.ac.kr/learningx/login/from_cc?result=Od%2Fab%2B";</script>`;
  const u = iframeLogin({ url: 'https://eclass.ks.ac.kr/google2fa/login/callback?result=x', text: html });
  if (u !== 'https://canvas.ks.ac.kr/learningx/login/from_cc?result=Od%2Fab%2B') throw new Error('iframeLogin failed: ' + u);
  if (iframeLogin({ url: 'https://eclass.ks.ac.kr/', text: '<p>none</p>' }) !== null) throw new Error('iframeLogin false positive');
  console.log('ok iframeLogin from_cc');
}
// portal menu failure -> specific reason, no lock
{ const { portalReason } = await import('./ks.js');
  ok(/somewhere else/.test(portalReason('menu not available after SSO (duplicate, 200, 10b)')), 'reason: duplicate session');
  ok(/Password OK/.test(portalReason('menu not available after SSO')), 'reason: menu after SSO');
  ok(/rejected the saved password/.test(portalReason('login rejected')), 'reason: rejected'); }
