// Portal/e-class parser + per-user sync tests. Portal and Canvas are mocked; no real credentials are used.
import { runPrivateSync, eclassConnect, submitOtp, continueEclass } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
import { parseTimetable, parseGrades, parseAttendance, parseSportalBoard, parsePortalProfile, Jar, decodeBody, iframeLogin, portalReason } from './ks.js';
import { friendlyPersonName, formatRoom, displayName, parseRefCode, inviteLadder, inviteLinks, inviteShareText } from './names.js';
import { qrSvg } from './qr.js';
import './public/logic.js';
const KSL = globalThis.KSL;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// ---- parsers ----
const grid = `<table><tr><th>TIME</th><th>MON</th><th>TUE</th><th>WED</th><th>THU</th><th>FRI</th></tr><tr><td>04<br>11:00-11:50</td><td></td><td>History of Photography<br>(YP812001)<br>이론+실습<br>Niall Ruddy<br>Bldg.30 #402</td><td></td><td></td><td></td></tr><tr><td>05<br>12:00-12:50</td><td></td><td>History of Photography<br>(YP812001)<br>이론+실습<br>Niall Ruddy<br>Bldg.30 #402</td><td></td><td></td><td></td></tr></table>`;
const tt = parseTimetable(grid); ok(tt.length === 1 && tt[0].day === 'Tue' && tt[0].start === '11:00' && tt[0].end === '12:50' && tt[0].room === 'Bldg.30 #402' && tt[0].professor === 'Niall Ruddy', 'real-format grid timetable merged');
ok(parseAttendance(`<table><tr><td>2026</td><td>2</td><td>OA212004</td><td>HRM</td><td>3</td><td>전공</td><td>X</td><td>25</td><td>1</td><td>0</td><td>1</td></tr></table>`)[0].status === 'present 25 · late 1 · left early 0 · absent 1', 'attendance real rows');
const list = `<table><tr><th>과목코드</th><th>교과목명</th><th>학점</th><th>담당교수</th><th>강의시간</th><th>강의실</th></tr><tr><td>C1</td><td>운영체제</td><td>3</td><td>김교수</td><td>월1-2</td><td>A101</td></tr></table>`;
ok(parseTimetable(list)[0].professor === '김교수', 'list timetable');
ok(parseGrades(`<table><tr><th>년도</th><th>교과목명</th><th>학점</th><th>등급</th><th>평점</th></tr><tr><td>2026-1</td><td>운영체제</td><td>3</td><td>A+</td><td>4.5</td></tr></table>`)[0].score === 'A+ · 4.5', 'grades');
const gCat = parseGrades(`<table><tr><th>년도</th><th>교과목명</th><th>학점</th><th>등급</th><th>이수구분</th></tr><tr><td>2023-1</td><td>경영학원론</td><td>3</td><td>A+</td><td>학부기초</td></tr></table>`);
ok(gCat[0] && gCat[0].category === '학부기초' && gCat[0].credits === '3', 'grades include 이수구분');

ok(parseAttendance(`<table><tr><th>교과목명</th><th>출석</th><th>결석</th><th>지각</th></tr><tr><td>운영체제</td><td>10</td><td>1</td><td>0</td></tr></table>`)[0].status.includes('absent 1'), 'attendance');
ok(parseSportalBoard(`<a href='?mCode=MN026-031&mode=view&mgr_seq=1&board_seq=99'>공지 <b>A</b></a></td><td class="date">2026.11.01</td>`)[0].id === 'sp|99', 'sportal board');

{
  const p = parsePortalProfile('<table><tr><th>학번</th><td>202312345</td><th>성명</th><td>박민준</td><th>영문명</th><td>PARK MINJUN</td></tr></table>');
  ok(p.nameKo === '박민준' && p.nameEn === 'PARK MINJUN', 'profile from labelled table');
  const p2 = parsePortalProfile('<div>박민준님 환영합니다</div><script>var userNm="박민준"; var engNm="PARK MINJUN";</script>');
  ok(p2.nameKo === '박민준' && p2.nameEn === 'PARK MINJUN', 'profile from menu greeting + JS');
  ok(!parsePortalProfile('<th>학번</th><td>a202312345</td>').nameEn && !parsePortalProfile('<th>학번</th><td>a202312345</td>').nameKo, 'student id is not a name');
  const p3 = parsePortalProfile("<td class='tdttlC1-1'>이름</td><td class='tdcontentC1-1'>가 나 다 라</td>");
  ok(p3.nameKo === '가 나 다 라', 'multi-token hangul name from 이름 field');
  ok(friendlyPersonName('PARK MINJUN', '박민준', 'Sardor') === 'Minjun', 'Korean-order English name -> given name');
  ok(friendlyPersonName('MINJUN PARK', '', 'Sardor') === 'Minjun', 'Western-order English name -> given name');
  ok(friendlyPersonName('TOSHMETOV SARDOR', '', 'X') === 'Sardor', 'all-caps family given -> given name');
  ok(friendlyPersonName('', '박민준', 'Sardor') === '박민준', 'Korean name when no English');
  ok(friendlyPersonName('', '', 'Sardor') === 'Sardor', 'Telegram fallback');
  ok(displayName({ first_name: 'Sardor', name: 'Minjun' }) === 'Minjun', 'displayName prefers portal name');
  ok(displayName({ first_name: 'Sardor' }) === 'Student', 'displayName never uses Telegram first name');
  ok(displayName({ name: '박민준', name_en: 'PARK MINJUN' }, '', 'en') === 'Minjun', 'en UI shows the friendly Latin name');
  ok(displayName({ name: '박민준', name_en: 'PARK MINJUN' }, '', 'uz') === 'Minjun' && displayName({ name: '박민준', name_en: 'PARK MINJUN' }, '', 'ru') === 'Minjun', 'uz and ru also show the Latin name');
  ok(displayName({ name: '박민준' }, '', 'en') === '박민준', 'no Latin name on file keeps the Korean name');
  ok(displayName({ name: '박민준', name_en: 'PARK MINJUN' }) === '박민준', 'without a language the previous behaviour is unchanged');
  ok(KSL.displayName({ name: '박민준', name_en: 'PARK MINJUN' }, '', 'en') === 'Minjun', 'the app greeting uses the Latin name in English');
  ok(KSL.displayName({ name: '박민준' }, '', 'en') === '박민준' && KSL.displayName({ name: '박민준', name_en: 'PARK MINJUN' }) === '박민준', 'the app greeting keeps the Korean name when there is no Latin one');
  ok(KSL.displayName({ first_name: 'Sardor', name: 'Minjun' }, '', 'uz') === 'Minjun', 'a Latin portal name is unchanged by the language');
  ok(formatRoom('Bldg.30 #702') === 'Bldg 30 · Room 702', 'format Bldg.30 #702');
  ok(formatRoom('Bldg.30 #402') === 'Bldg 30 · Room 702'.replace('702','402'), 'format Bldg.30 #402');
  ok(formatRoom('9-301') === 'Bldg 9 · Room 301', 'format 9-301');
  ok(parseRefCode('ref_ab23cd45') === 'ab23cd45' && !parseRefCode('ref_OWNUID01'), 'legacy ref_ code still parses');
  ok(parseRefCode('ab23cd') === 'ab23cd' && parseRefCode('https://t.me/korean_universities_bot?start=ab23cd') === 'ab23cd', 'bare 6-char code and t.me URL parse');
  ok(inviteLinks('ab23cd').link.includes('start=ab23cd') && !inviteLinks('ab23cd').link.includes('start=ref_'), 'new invite links drop ref_ prefix');
  ok(inviteLinks('ab23cd').pretty === 't.me/korean_universities_bot?start=ab23cd', 'pretty link has no https');
  ok(inviteLinks('ab23cd', 'ksuni_bot').link.includes('t.me/ksuni_bot?start=ab23cd'), 'invite link uses the given bot username');
  const share = inviteShareText(inviteLinks('ab23cd').link);
  ok(share.startsWith('Korean Universities') && share.includes('unofficial app') && share.trim().endsWith('t.me/korean_universities_bot?start=ab23cd') && !share.includes('https://'), 'share text leads with the pitch and puts the pretty link last');
  const svg = qrSvg(inviteLinks('demo8k2p').link, { sizePx: 240, pad: 3 });
  ok(/^<svg /.test(svg) && /viewBox="0 0 (35|39) \1"/.test(svg) && /width="240"/.test(svg) && svg.length > 2000, 'invite QR svg is a crisp 240px code');
  ok(inviteLadder(2).badge === 'Campus starter' && inviteLadder(2).next.at === 3, 'milestone ladder');
}

const j = new Jar(); j.set('bandi.ks.ac.kr', 'a=1; Domain=.ks.ac.kr; Path=/'); j.set('portal.ks.ac.kr', 'b=2; Path=/');
ok(j.header('https://apps.ks.ac.kr/x') === 'a=1' && j.header('https://portal.ks.ac.kr/') === 'a=1; b=2', 'cookie jar domains');
ok(decodeBody(new Uint8Array([0xbf, 0xf9]), 'text/html; charset=euc-kr') === '월', 'euc-kr decode');
{
  const html = `<script>var iframe=document.createElement('iframe');iframe.src="https://canvas.ks.ac.kr/learningx/login/from_cc?result=Od%2Fab%2B";</script>`;
  ok(iframeLogin({ url: 'https://eclass.ks.ac.kr/google2fa/login/callback?result=x', text: html }) === 'https://canvas.ks.ac.kr/learningx/login/from_cc?result=Od%2Fab%2B', 'iframeLogin from_cc');
  ok(iframeLogin({ url: 'https://eclass.ks.ac.kr/', text: '<p>none</p>' }) === null, 'iframeLogin no false positive');
  ok(/somewhere else/.test(portalReason('menu not available after SSO (duplicate, 200, 10b)')), 'reason: duplicate session');
  ok(/Password OK/.test(portalReason('menu not available after SSO')), 'reason: menu after SSO');
  ok(/rejected/.test(portalReason('login rejected')), 'reason: rejected');
}

// ---- mocked portal + e-class ----
const env = {
  DB: makeD1(), KV: makeKV(), CRED_KEY: Buffer.from('c'.repeat(32)).toString('base64'), SESSION_SECRET: 'sess-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests',
  AI: { run: async () => ({ response: 'translated' }) }, APP_ORIGIN: 'https://x.dev',
};
const UID = '5001', ID = 'a202300001', PW = 'pw';
const us = new UserStore(env, UID);
await us.put('cred', JSON.stringify({ id: ID, pw: PW }));
const calls = []; const loginBodies = []; let reject = false;
globalThis.fetch = async (u, o = {}) => { u = String(u); calls.push(u); const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
  if (u.endsWith('/user/login.do')) { loginBodies.push(o.body || ''); return reject ? H('fail', 200) : H('', 302, { location: 'https://bandi.ks.ac.kr/sso/apply/sid?x=1', 'set-cookie': 'JSESSIONID=p1; Path=/' }); }
  if (u.includes('bandi.ks.ac.kr')) return H('', 302, { location: 'http://portal.ks.ac.kr/sso/agentProc.jsp', 'set-cookie': 'kssso=z; Domain=.ks.ac.kr; Path=/' });
  if (u.includes('agentProc.jsp')) { ok(u.startsWith('https://'), 'agentProc via https'); return H("var sKey = encodeURIComponent('ab+/=');"); }
  if (u.includes('SSOwebagent_v2') || u.includes('sso_processing')) { ok(u.includes('KSINFO=ab%252B%252F%253D'), 'KSINFO double-encoded'); return H('{}'); }
  if (u.includes('KsuMenuServlet')) { ok(o.headers.referer === 'https://apps.ks.ac.kr/ksu/', 'menu referer'); return H('<a href="https://sugang.ks.ac.kr/sug/sug.Sug0026q.do?cmd=portal&tname=00058">m</a>'); }
  if (u.includes('Sug0026q')) { if (o.method === 'GET') ok(o.headers.referer.includes('KsuMenuServlet') && o.headers.cookie.includes('kssso=z'), 'timetable w/ menu referer + sso cookie'); return H(list); }
  if (u.includes('Sug0051q')) return H(`<table><tr><th>교과목명</th><th>등급</th></tr><tr><td>운영체제</td><td>A</td></tr></table>`);
  if (u.includes('person_chulgyeol')) return H(`<table><tr><th>교과목명</th><th>출석</th><th>결석</th></tr><tr><td>운영체제</td><td>9</td><td>0</td></tr></table>`);
  if (u.includes('MN146')) return H(`<a href='?mCode=MN026-031&mode=view&mgr_seq=1&board_seq=7'>공지</a></td><td class="date">2026.11.01</td>`);
  if (u.includes('customs/sso/portal.php')) return H('', 302, { location: 'https://portal.ks.ac.kr/sso/extLogin/LMS1_Connect.jsp' });
  if (u.includes('LMS1_Connect')) return H('<form method="post" id="lmsGo" action="https://econtents.ks.ac.kr/index.php"><input type="hidden" name="pam1" value="a1"></form><script>document.getElementById("lmsGo").submit();</script>');
  if (u.includes('econtents.ks.ac.kr/index.php')) { ok(o.method === 'POST' && o.body.includes('pam1=a1'), 'auto-submit form'); return H('<script>let url = "https://canvas.ks.ac.kr/learningx/google2fa/callback?result=R1";</script>'); }
  if (u.includes('google2fa/callback') && !u.includes('login/callback')) return H('<title>Google OTP authentication</title><div id="root" data-user_login="2023" data-result="R1" data-catalog_url="https://eclass.ks.ac.kr" data-from="cc">', 200, { 'set-cookie': 'xn_api_token=TK; Path=/' });
  if (u.includes('google2fa/authenticate')) { ok(o.headers.authorization === 'Bearer TK' && o.body.includes('one_time_password=123456'), 'otp submit w/ bearer'); return new Response(null, { status: 204 }); }
  if (u.includes('google2fa/login/callback')) { if (globalThis.__lost && !globalThis.__relogged) return H('', 302, { location: 'https://portal.ks.ac.kr/logout.do' }); return H('', 302, { location: 'https://canvas.ks.ac.kr/', 'set-cookie': '_normandy_session=S; Path=/' }); }
  if (u.endsWith('/api/v1/users/self')) return globalThis.__lost && !globalThis.__relogged ? H('{}', 401) : H('{"id":1}');
  if (globalThis.__lost && u.includes('eclass.ks.ac.kr/redirect/lms') && !globalThis.__relogged) return H('', 302, { location: 'https://portal.ks.ac.kr/logout.do' });
  if (globalThis.__lost && u.endsWith('/logout.do')) return H('', 302, { location: 'https://portal.ks.ac.kr/login.do' });
  if (u === 'https://canvas.ks.ac.kr/') return H('<html>dashboard</html>');
  if (u.includes('/api/v1/users/self/courses')) return H('while(1);[{"id":5,"name":"OS","enrollments":[{"computed_current_score":91}]}]');
  if (u.includes('/assignments')) return H(JSON.stringify([{ id: 1, name: 'HW1', due_at: new Date(Date.now() + 864e5).toISOString(), html_url: 'https://canvas.ks.ac.kr/a/1' }]));
  if (u.includes('/announcements')) return H('[{"id":3,"title":"Midterm","context_code":"course_5","posted_at":"2026-11-01T00:00:00Z","message":"<p>hi</p>"}]');
  if (u.includes('/logout_v2.jsp')) return H('');
  return H('', 404); };
const rewind = async () => { const st = await us.get('state', 'json'); if (st && st.privateSync) { st.privateSync.userRunAt = null; st.privateSync.nextAllowedAt = null; await us.put('state', JSON.stringify(st)); } };
const inv = async f => { const n0 = calls.length; const r = await f(); return [r, calls.length - n0]; };

let r = await runPrivateSync(env, us, UID, 'https://x.dev', 'app');
ok(r.status === 'ok' && r.portal.items === 4, 'portal synced (' + JSON.stringify(r).slice(0, 160) + ')');
ok(loginBodies.length === 1 && /userPass=pw/.test(loginBodies[0]) && calls.every(u => !u.includes('userPass')), 'password only in the login POST body, never in a URL');
ok((await us.get('items:portal', 'json')).some(i => i.type === 'timetable'), 'portal items stored per user');
ok((await us.get('portal:jar', 'json')) !== null, 'portal jar kept briefly for the e-class connect');
r = await runPrivateSync(env, us, UID, 'https://x.dev', 'app'); ok(r.throttled, '30 min sync throttle');

{ // one-time e-class connect reuses the portal session
  const n0 = calls.length;
  const c = await eclassConnect(env, us, UID, 'https://x.dev');
  ok(c.status === 'otp_needed' && c.otpExpiresAt, 'e-class asks for the typed code');
  ok(!calls.slice(n0).some(u => u.endsWith('/user/login.do')), 'connect reused the sign-in jar (no second login)');
  ok((await us.get('eclass:pending', 'json')) !== null, 'pending OTP request stored (sealed, 10 min)');
  ok((await us.get('eclass:jar')) === null, 'no e-class session before the code');
}
let o = await submitOtp(env, us, UID, 'https://x.dev', '123456');
ok(o.ok && o.continue, 'OTP accepted -> continue');
const drive = async () => { let x, n, max = 0, steps = 0; do { [x, n] = await inv(() => continueEclass(env, us, UID, 'https://x.dev')); max = Math.max(max, n); steps++; } while (x.continue && steps < 15); return { r: x, max, steps }; };
let d = await drive();
ok(d.r.done && d.max < 45, 'e-class flow completes in ' + d.steps + ' steps, max ' + d.max + ' subrequests');
ok((await us.get('items:eclass', 'json')).length === 3 && (await us.get('eclass:jar', 'json')), 'e-class items + session saved');

{ // 14:32 replay: post-OTP chain bounces into portal logout -> re-login in its own step, then Canvas
  await us.put('eclass:pending', JSON.stringify({ result: 'R1', user_login: '2023', catalog_url: 'https://eclass.ks.ac.kr', from: 'cc', jar: [{ d: 'canvas.ks.ac.kr', n: 'xn_api_token', v: 'TK', p: '/' }] }), { expirationTtl: 600 });
  await us.delete('eclass:jar');
  globalThis.__lost = true; globalThis.__relogged = false;
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o2) => { if (String(u).endsWith('/user/login.do')) globalThis.__relogged = true; return real(u, o2); };
  const [o2, n2] = await inv(() => submitOtp(env, us, UID, 'https://x.dev', '123456'));
  ok(o2.ok && o2.continue && n2 < 10, 'portal-lost chain stops fast (' + n2 + ' fetches)');
  const dd = await drive();
  ok(dd.r.done && dd.max < 45 && globalThis.__relogged, 'portal re-login + Canvas in separate steps, max ' + dd.max);
  globalThis.fetch = real; globalThis.__lost = false; globalThis.__relogged = false;
}
// budget guard: a Jar refuses the 41st fetch
{ const { req: rq } = await import('./ks.js'); const jj = new Jar([], 3); let err; try { for (let i = 0; i < 5; i++) await rq(jj, 'https://canvas.ks.ac.kr/x'); } catch (e) { err = e; } ok(err && err.budget && jj.n === 4, 'jar budget throws before exceeding the limit'); }

// lockout: a rejected saved password is deleted and never retried automatically
{ await rewind(); reject = true; const b = await runPrivateSync(env, us, UID, 'https://x.dev', 'app');
  ok(b.error === 'wrong' && b.retryAt, 'rejected saved password -> wrong + retryAt');
  const cred = await us.get('cred', 'json'); ok(cred && !cred.pw, 'rejected saved password deleted');
  await rewind(); const n = calls.length; const b2 = await runPrivateSync(env, us, UID, 'https://x.dev', 'app');
  ok(b2.status === 'needs_password' && calls.length === n, 'no automatic retry (zero portal calls)');
  env.DB.raw.prepare('UPDATE login_guard SET fails = 0, until = 0').run(); await us.delete('login:guard');
  await us.put('cred', JSON.stringify({ id: ID, pw: 'new' })); reject = false; await rewind();
  const b3 = await runPrivateSync(env, us, UID, 'https://x.dev', 'app'); ok(['ok', 'eclass_loading'].includes(b3.status), 'a new password unblocks the next sync (' + JSON.stringify(b3).slice(0, 160) + ')');
}
await us.put('cred', JSON.stringify({ id: ID })); await rewind();
{ const n = await runPrivateSync(env, us, UID, 'https://x.dev', 'app'); ok(n.status === 'needs_password', 'needs_password when only the student id is saved (' + JSON.stringify(n).slice(0, 160) + ')'); }
await us.delete('cred'); await rewind();
{ const n = await runPrivateSync(env, us, UID, 'https://x.dev', 'app'); ok(n.status === 'needs_signin', 'no saved account -> needs_signin'); }
ok(us.uid === UID && (await us.keys()).every(k => typeof k === 'string'), 'store is scoped to one uid');
