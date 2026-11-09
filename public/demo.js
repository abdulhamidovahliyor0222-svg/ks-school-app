// Demo data for ?demo=1 (no server calls). Shapes mirror what the LMS sync pushes.
(function () {
const now = Date.now(); const d = n => new Date(now + 9 * 36e5 + n * 864e5).toISOString().slice(0, 16).replace('T', ' ');
const P = (o, i) => ({ tab: 'portal', id: 'p' + i, ts: now - i * 1e5, ...o });
const E = (o, i) => ({ tab: 'eclass', id: 'e' + i, ts: now - i * 3e6, ...o });
const portal = [
  { type: 'timetable', title: 'Data Structures', day: 'Mon', start: '10:30', end: '11:45', room: '9-301', professor: 'Prof. Kim', email: 'prof.kim@example.ac.kr', credits: '3' },
  { type: 'timetable', title: 'Korean Language II', day: 'Mon', start: '13:30', end: '15:15', room: '3-204', professor: 'Prof. Lee', credits: '3' },
  { type: 'timetable', title: 'Linear Algebra', day: 'Tue', start: '09:00', end: '10:15', room: '5-102', professor: 'Prof. Park', credits: '3' },
  { type: 'timetable', title: 'Data Structures', day: 'Tue', start: '13:00', end: '14:15', room: '9-301', professor: 'Prof. Kim', email: 'prof.kim@example.ac.kr', credits: '3' },
  { type: 'timetable', title: 'Web Programming', day: 'Tue', start: '15:00', end: '17:45', room: '9-507', professor: 'Prof. Choi', credits: '3' },
  { type: 'timetable', title: 'Linear Algebra', day: 'Thu', start: '09:00', end: '10:15', room: '5-102', professor: 'Prof. Park', credits: '3' },
  { type: 'timetable', title: 'Global Business English', day: 'Thu', start: '13:30', end: '15:15', room: '1-410', professor: 'Prof. Smith', credits: '2' },
  { type: 'attendance', title: 'Data Structures', course: 'Data Structures', score: '13/14', status: 'present 13 · late 1' },
  { type: 'attendance', title: 'Linear Algebra', course: 'Linear Algebra', score: '12/14', status: 'present 12 · absent 2' },
  { type: 'attendance', title: 'Web Programming', course: 'Web Programming', score: '7/7', status: 'present 7' },
  { type: 'attendance', title: 'Korean Language II', course: 'Korean Language II', score: '10/14', status: 'present 10 · absent 4' },
  { type: 'attendance', title: 'Global Business English', course: 'Global Business English', score: '13/14', status: 'present 13' },
  { type: 'grade', title: 'Korean Language I', course: 'Korean Language I', score: 'A+', credits: '3' },
].map(P);
const eclass = [
  { type: 'assignment', title: 'Report #3: Hash tables', course: 'Data Structures', due: d(0.35), status: 'not submitted', desc: 'Submit a PDF on e-class.' },
  { type: 'assignment', title: 'Quiz 5', course: 'Linear Algebra', due: d(2.4), status: 'not submitted' },
  { type: 'assignment', title: 'Portfolio page', course: 'Web Programming', due: d(6), status: 'not submitted' },
  { type: 'assignment', title: 'Report #2', course: 'Data Structures', due: d(-9), status: 'submitted' },
  { type: 'assignment', title: 'Homework 4', course: 'Linear Algebra', due: d(-3), status: 'not submitted' },
  { type: 'assignment', title: 'Essay draft', course: 'Global Business English', due: d(-5), status: 'submitted' },
  { type: 'grade', title: 'Quiz 1', course: 'Data Structures', score: '9/10' }, { type: 'grade', title: 'Midterm', course: 'Data Structures', score: '86/100' },
  { type: 'grade', title: 'Quiz 3', course: 'Linear Algebra', score: '8/10' }, { type: 'grade', title: 'Midterm', course: 'Linear Algebra', score: '64/100' },
  { type: 'grade', title: 'Lab 1', course: 'Web Programming', score: '20/20' }, { type: 'grade', title: 'Lab 2', course: 'Web Programming', score: '18/20' },
  { type: 'grade', title: 'Presentation', course: 'Global Business English', score: '92/100' },
  { type: 'announcement', title: 'Room change for next week', course: 'Data Structures', date: d(0).slice(0, 10) },
  { type: 'attendance', title: 'Week 9', course: 'Linear Algebra', status: '결석' },
].map(E);
const N = (tab, label, a) => a.map(([t, dd], i) => ({ tab, type: 'notice', id: tab + i, label, title: t, date: d(-dd).slice(0, 10), ts: now - dd * 864e5 - i * 1e3, url: 'https://kscms.ks.ac.kr' }));
const data = { me: { first_name: 'Ali' }, state: { paused: false, alerts: { news: true, scholar: true, jobs: true, eclass: true, portal: true }, lastCheck: new Date(now - 4 * 6e4).toISOString(), privateSync: { status: 'ok', lastSynced: new Date(now - 12 * 6e4).toISOString() } },
  items: { portal, eclass,
    news: N('news', 'Campus notices', [['네트워크 장비 업데이트에 따른 교내 IT 웹 서비스 일시 중단 안내', 1], ['2026-2학기 기말고사 일정 안내', 0], ['Global Week festival 2026', 3]]),
    scholar: N('scholar', 'Scholarships', [['2027-1학기 국가장학금 1차 신청 안내', 0], ['International student merit scholarship', 6]]),
    jobs: N('jobs', 'Jobs', [['부산 청년 일자리 박람회 참가자 모집', 4]]) } };
const PS = new URLSearchParams(location.search);
if (PS.get('ps') === 'otp') data.state.privateSync = { status: 'otp_needed', otpExpiresAt: new Date(now + 4 * 6e4 + 32e3).toISOString(), lastSynced: new Date(now - 5 * 36e5).toISOString() };
if (PS.get('ps') === 'error') data.state.privateSync = { status: 'error', message: 'E-class login timed out after 60 seconds while waiting for the portal SSO redirect', lastSynced: new Date(now - 26 * 36e5).toISOString() };
// ?real=1 loads a local-only fixture (fixtures/real.json via devserver.mjs, never deployed) shaped like the live KV
if (PS.has('real')) try { const x = new XMLHttpRequest(); x.open('GET', '/fixture.json', false); x.send(); if (x.status === 200) { const f = JSON.parse(x.responseText); data.items.portal = f.portal; data.items.eclass = f.eclass || []; data.me.first_name = 'Ali'; } } catch {}
window.demoApi = async (path, body) => {
  if (Q.has('empty')) { data.items = { news: [], scholar: [], jobs: [], eclass: [], portal: [] }; }
  if (path === '/api/feed') return Promise.resolve(JSON.parse(JSON.stringify(data)));
  if (path === '/api/state') { if (typeof body.paused === 'boolean') data.state.paused = body.paused; Object.assign(data.state.alerts, body.alerts || {}); return Promise.resolve({ ok: true, state: JSON.parse(JSON.stringify(data.state)) }); }
  if (path === '/api/logout') return { ok: true };
  if (path === '/api/login') { await new Promise(r => setTimeout(r, 400)); demoApi.f = demoApi.f || 0;
    if (body.password === 'demo') { demoApi.f = 0; return { ok: true, token: 'demo', exp: new Date(Date.now() + (body.keep ? 30 * 864e5 : 432e5)).toISOString() }; }
    const n = ++demoApi.f; const e = new Error(n >= 5 ? 'locked' : 'wrong'); e.status = n >= 5 ? 429 : 401; e.body = n >= 5 ? { error: 'locked', retryAt: new Date(Date.now() + 9e5).toISOString() } : { error: 'wrong', left: 5 - n }; if (n >= 5) demoApi.f = 0; throw e; }
  if (path === '/private/eclass-submit') { const e = new Error('not_ready'); e.status = 501; throw e; }
  if (path === '/api/sync' && PS.get('ps')) return { ok: true, privateSync: data.state.privateSync };
  if (path === '/api/sync') { data.state.privateSync = { ...data.state.privateSync, status: 'requested' }; return Promise.resolve({ ok: true, privateSync: data.state.privateSync }); }
  return Promise.resolve({ ok: true, throttled: true });
};
const Q = new URLSearchParams(location.search);
})();
