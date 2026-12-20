// Demo data for ?demo=1 (no server calls). Shapes mirror the real API.
(function () {
const now = Date.now(); const d = n => new Date(now + 9 * 36e5 + n * 864e5).toISOString().slice(0, 16).replace('T', ' ');
const P = (o, i) => ({ tab: 'portal', id: 'p' + i, ts: now - i * 1e5, ...o });
const E = (o, i) => ({ tab: 'eclass', id: 'e' + i, ts: now - i * 3e6, ...o });
const portal = [
  { type: 'timetable', title: 'Data Structures', day: 'Mon', start: '10:30', end: '11:45', room: '9-301', professor: 'Prof. Kim', email: 'prof.kim@example.ac.kr', credits: '3' },
  { type: 'timetable', title: 'Korean Language II', day: 'Mon', start: '13:30', end: '15:15', room: '3-204', professor: 'Prof. Lee', credits: '3' },
  { type: 'timetable', title: 'Linear Algebra', day: 'Tue', start: '09:00', end: '10:15', room: 'Bldg.30 #702', professor: 'Prof. Park', credits: '3' },
  { type: 'timetable', title: 'Data Structures', day: 'Tue', start: '13:00', end: '14:15', room: '9-301', professor: 'Prof. Kim', email: 'prof.kim@example.ac.kr', credits: '3' },
  { type: 'timetable', title: 'Web Programming', day: 'Tue', start: '15:00', end: '17:45', room: '9-507', professor: 'Prof. Choi', credits: '3' },
  { type: 'timetable', title: 'Linear Algebra', day: 'Thu', start: '09:00', end: '10:15', room: 'Bldg.30 #702', professor: 'Prof. Park', credits: '3' },
  { type: 'timetable', title: 'Global Business English', day: 'Thu', start: '13:30', end: '15:15', room: '1-410', professor: 'Prof. Smith', credits: '2' },
  { type: 'attendance', title: 'Data Structures', course: 'Data Structures', score: '13/14', status: 'present 13 · late 1' },
  { type: 'attendance', title: 'Linear Algebra', course: 'Linear Algebra', score: '12/14', status: 'present 12 · absent 2' },
  { type: 'attendance', title: 'Web Programming', course: 'Web Programming', score: '7/7', status: 'present 7' },
  { type: 'attendance', title: 'Korean Language II', course: 'Korean Language II', score: '10/14', status: 'present 10 · absent 4' },
  { type: 'attendance', title: 'Global Business English', course: 'Global Business English', score: '13/14', status: 'present 13' },
  { type: 'timetable', title: 'Career Exploration', day: 'Wed', start: '10:00', end: '11:50', room: 'Bldg.12 #305', professor: 'Prof. Han', credits: '1' },
  { type: 'timetable', title: 'Independent Study', day: 'Fri', start: '16:00', end: '16:50', room: '12-110', professor: 'Prof. Oh', credits: '1' },
  { type: 'attendance', title: 'Career Exploration', course: 'Career Exploration', score: '6/6', status: 'present 6' },
].map(P);
const TERM = '2026-2';
portal.forEach(it => { if (['timetable', 'attendance'].includes(it.type) && !it.date) it.date = TERM; });
const past = [
  ['2023-1', 'College Life Design', 1, 'P', '기초교양'],
  ['2023-1', 'Korean Writing (1)', 2, 'A+', '기초교양'],
  ['2023-1', 'Korean Speaking (1)', 2, 'A0', '기초교양'],
  ['2023-1', 'Korean Reading (1)', 2, 'A+', '기초교양'],
  ['2023-1', 'Principles of Management', 3, 'A0', '학부기초'],
  ['2023-1', 'Principles of Accounting', 3, 'B+', '학부기초'],
  ['2023-1', 'Self Management', 3, 'A+', '선택교양'],
  ['2023-1', 'Digital Skills', 2, 'A0', '선택교양'],
  ['2023-2', 'Korean Writing (2)', 2, 'A0', '기초교양'],
  ['2023-2', 'Korean Speaking (2)', 2, 'A+', '기초교양'],
  ['2023-2', 'Korean Reading (2)', 2, 'B+', '기초교양'],
  ['2023-2', 'Korean Manners & Customs', 2, 'A0', '기초교양'],
  ['2023-2', 'Principles of Economics', 3, 'B+', '학부기초'],
  ['2023-2', 'Business Statistics', 3, 'A0', '학부기초'],
  ['2023-2', 'Empathy & Communication', 2, 'A+', '선택교양'],
  ['2023-2', 'Creative Convergence', 2, 'A0', '선택교양'],
  ['2024-1', 'Career Design', 1, 'P', '기초교양'],
  ['2024-1', 'Character Reflection', 2, 'A0', '기초교양'],
  ['2024-1', 'Business Communication I', 3, 'A+', '학부기초'],
  ['2024-1', 'Introduction to Global Business', 3, 'A0', '학부기초'],
  ['2024-1', 'Principles of Marketing', 3, 'B+', '전공'],
  ['2024-1', 'Organizational Behavior', 3, 'A0', '전공'],
  ['2024-1', 'Management Science', 3, 'A+', '전공'],
  ['2024-2', 'Financial Management', 3, 'A0', '전공'],
  ['2024-2', 'Management Information Systems', 3, 'B+', '전공'],
  ['2024-2', 'Business Data Analysis', 3, 'A+', '전공'],
  ['2024-2', 'Consumer Behavior', 3, 'A0', '전공'],
  ['2024-2', 'Sports and Health', 3, 'B+', '자유선택'],
  ['2025-1', 'Strategic Management', 3, 'A0', '전공'],
  ['2025-1', 'Human Resource Management', 3, 'B+', '전공'],
  ['2025-1', 'International Business', 3, 'A+', '전공'],
  ['2025-1', 'Market Research', 3, 'A0', '전공'],
  ['2025-1', 'Campus Elective I', 3, 'A0', '자유선택'],
  ['2025-2', 'Brand Management', 3, 'A+', '전공'],
  ['2025-2', 'Service Operations', 3, 'A0', '전공'],
  ['2025-2', 'Distribution Systems', 3, 'B+', '전공'],
  ['2025-2', 'Campus Elective II', 3, 'A0', '자유선택'],
  ['2025-2', 'Campus Elective III', 3, 'A+', '자유선택'],
  ['2026-1', 'Korean Language I', 3, 'A+', '기초교양'],
  ['2026-1', 'Business Communication II', 3, 'A0', '전공'],
  ['2026-1', 'Enterprise Resource Planning', 3, 'B+', '전공'],
  ['2026-1', 'Global Seminar', 3, 'A+', '전공'],
  ['2026-1', 'Campus Elective IV', 3, 'A0', '자유선택']
];
const termGpa = { '2023-1': ['3.90', 18], '2023-2': ['3.78', 18], '2024-1': ['3.82', 18], '2024-2': ['3.85', 15], '2025-1': ['3.76', 15], '2025-2': ['3.92', 15], '2026-1': ['3.88', 15] };
past.forEach((row, i) => {
  const [date, title, credits, score, category] = row;
  portal.push(P({ type: 'grade', title, course: title, score, credits: String(credits), date, category }, 200 + i));
});
Object.entries(termGpa).forEach(([date, [score, credits]], i) => {
  portal.push(P({ type: 'grade', title: 'GPA ' + date, label: 'term', score, credits: String(credits), date }, 400 + i));
});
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
const data = { me: { first_name: 'TelegramUser', telegram_first_name: 'TelegramUser', name: 'Minjun', name_en: 'PARK MINJUN', name_ko: '박민준', studentId: 'a2••••••••000' }, invite: null, state: { paused: false, alerts: { news: true, scholar: true, jobs: true, eclass: true, portal: true }, lastCheck: new Date(now - 4 * 6e4).toISOString(), privateSync: { status: 'ok', lastSynced: new Date(now - 12 * 6e4).toISOString() } },
  items: { portal, eclass,
    news: N('news', 'Campus notices', [['네트워크 장비 업데이트에 따른 교내 IT 웹 서비스 일시 중단 안내', 1], ['2026-2학기 기말고사 일정 안내', 0], ['Global Week festival 2026', 3]]),
    scholar: N('scholar', 'Scholarships', [['2027-1학기 국가장학금 1차 신청 안내', 0], ['International student merit scholarship', 6]]),
    jobs: N('jobs', 'Jobs', [['부산 청년 일자리 박람회 참가자 모집', 4]]) } };
// Demo-only pair so the Translated sheet can be exercised. The other campus rows stay in Korean with no invented English. Live board rows still have no article body.
{ const n0 = data.items.news[0]; if (n0) { const koTitle = n0.title; n0.title = 'Campus IT services will pause for a network update'; n0.desc = 'Campus IT web services will stop briefly while network equipment is updated. The exact window is in the original post.'; n0.ko = { title: koTitle, desc: '네트워크 장비 업데이트로 교내 IT 웹 서비스가 잠시 중단됩니다.' }; n0.tr = true; n0.date = d(0).slice(0, 10); n0.ts = now + 1000; } }
const PS = new URLSearchParams(location.search);
if (PS.get('name')) { data.me.name = PS.get('name'); data.me.name_ko = PS.get('name'); data.me.name_en = PS.get('name'); }
if (PS.has('nodue')) { data.items.eclass = (data.items.eclass || []).filter(x => x.type !== 'assignment'); data.items.portal = (data.items.portal || []).filter(x => x.type !== 'assignment'); }

if (PS.get('ps') === 'otp') data.state.privateSync = { status: 'otp_needed', otpExpiresAt: new Date(now + 4 * 6e4 + 32e3).toISOString(), lastSynced: new Date(now - 5 * 36e5).toISOString() };
if (['requested', 'running', 'eclass_loading'].includes(PS.get('ps'))) data.state.privateSync = { status: PS.get('ps'), lastSynced: new Date(now - 5 * 36e5).toISOString() };
if (PS.get('ps') === 'error') data.state.privateSync = { status: 'error', message: 'E-class login timed out after 60 seconds while waiting for the portal SSO redirect', lastSynced: new Date(now - 26 * 36e5).toISOString() };
if (PS.get('ps') === 'needs_password') data.state.privateSync = { status: 'needs_password', message: 'Enter your portal password to sync (it is not saved).' };
if (PS.has('empty')) data.items = { news: [], scholar: [], jobs: [], eclass: [], portal: [] };
// ?real=1 loads a local-only fixture (fixtures/real.json via devserver.mjs, never deployed)
if (PS.has('real')) try { const x = new XMLHttpRequest(); x.open('GET', '/fixture.json', false); x.send(); if (x.status === 200) { const f = JSON.parse(x.responseText); data.items.portal = f.portal; data.items.eclass = f.eclass || []; data.me.first_name = 'TelegramUser'; data.me.name = 'Minjun'; data.me.name_en = 'PARK MINJUN'; data.me.name_ko = '박민준'; } } catch { }

const demoMe = { consent: !PS.has('consent'), consentVersion: '2026-11-09', signedIn: true, configured: true, lang: PS.get('lang') || 'en', university: (PS.has('picker') || PS.get('tab') === 'picker') ? null : { id: 'ks', nameEn: 'Kyungsung University', nameKo: '경성대학교', region: 'busan', ready: true }, waitlist: [], applock: { enabled: false, bio: false, remaining: 5 } };
let demoLock = { enabled: false, bio: false, pin: '', fails: 0 };
if (PS.has('applock')) { demoLock = { enabled: true, bio: true, pin: '2580', fails: 0 }; demoMe.applock = { enabled: true, bio: true, remaining: 5 }; }
const demoLockPublic = () => ({ enabled: !!demoLock.enabled, bio: !!demoLock.bio, remaining: Math.max(0, 5 - (demoLock.fails || 0)) });
const acct = { studentId: 'a2••••••••000', name: 'Minjun', name_en: 'PARK MINJUN', name_ko: '박민준', savedPassword: true, eclass: { connected: PS.get('eclass') === '1', until: PS.get('eclass') === '1' ? new Date(now + 6 * 36e5).toISOString() : null }, consentAt: new Date(now - 864e5).toISOString(), sessionExp: new Date(now + 12 * 36e5).toISOString() };
const invite = {"code":"demk2p","start":"https://t.me/korean_universities_bot?start=demk2p","startapp":"https://t.me/korean_universities_bot?startapp=demk2p","link":"https://t.me/korean_universities_bot?start=demk2p","pretty":"t.me/korean_universities_bot?start=demk2p","shareText":"Korean Universities is a free unofficial app for international students in Korea. Check your timetable, grades, assignments and campus notices in English — starting at Kyungsung University. Each student signs in with their own portal account, and your data stays private.\n\nJoin with my link:\nt.me/korean_universities_bot?start=demk2p","joined":2,"signedIn":1,"badge":"Campus starter","badgeId":"starter","next":{"at":3,"label":"Connector","left":1,"blurb":"Three friends are in."},"earned":[{"at":1,"id":"starter","label":"Campus starter"}],"qr":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 35 35\" width=\"240\" height=\"240\" shape-rendering=\"crispEdges\" aria-hidden=\"false\" role=\"img\"><rect width=\"100%\" height=\"100%\" fill=\"#ffffff\"/><g fill=\"#0B0820\"><rect x=\"3\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"3\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"4\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"5\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"6\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"7\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"8\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"9\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"10\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"10\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"10\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"10\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"10\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"11\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"12\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"13\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"14\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"15\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"16\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"17\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"18\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"19\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"20\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"21\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"22\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"10\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"23\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"24\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"25\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"26\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"27\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"14\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"31\" y=\"28\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"19\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"29\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"18\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"21\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"23\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"30\" y=\"30\" width=\"1\" height=\"1\"/><rect x=\"3\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"4\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"5\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"6\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"7\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"8\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"9\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"11\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"12\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"13\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"15\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"16\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"17\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"20\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"22\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"24\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"25\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"26\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"27\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"28\" y=\"31\" width=\"1\" height=\"1\"/><rect x=\"29\" y=\"31\" width=\"1\" height=\"1\"/></g></svg>","username":"korean_universities_bot"};
data.invite = invite;

let fails = 0;
window.demoApi = async (path, body = {}) => {
  if (path === '/api/me') return { ...demoMe, me: JSON.parse(JSON.stringify(data.me)), lang: demoMe.lang, university: demoMe.university, waitlist: demoMe.waitlist || [], applock: demoLockPublic() };
  if (path === '/api/lang') { demoMe.lang = String((body && (body.lang || body.language)) || 'en'); return { ok: true, lang: demoMe.lang }; }
  if (path === '/api/university') {
    const id = body && (body.id || body.university_id);
    const u = (window.__KS_UNIS || []).find(x => x.id === id);
    if (!u) return { ok: false, error: 'unknown' };
    if (!u.ready) return { ok: false, error: 'not_ready', university: u };
    demoMe.university = { id: u.id, nameEn: u.nameEn, nameKo: u.nameKo, region: u.region, ready: true };
    return { ok: true, university: demoMe.university };
  }
  if (path === '/api/university/notify') {
    const id = body && (body.id || body.university_id);
    const u = (window.__KS_UNIS || []).find(x => x.id === id);
    if (!u) return { ok: false, error: 'unknown' };
    if (u.ready) return { ok: false, error: 'already_ready', university: u };
    demoMe.waitlist = Array.from(new Set([...(demoMe.waitlist || []), id]));
    return { ok: true, notified: true, university: { id: u.id, nameEn: u.nameEn, nameKo: u.nameKo, region: u.region, ready: false } };
  }
  if (path === '/api/universities') return { regions: window.__KS_REGIONS || [], universities: window.__KS_UNIS || [] };
  if (path === '/api/invite') return JSON.parse(JSON.stringify(invite));
  if (path === '/api/invite/claim') return { ok: true, already: true };
  if (path === '/api/consent') { demoMe.consent = true; return { ok: true }; }
  if (path === '/api/feed') return JSON.parse(JSON.stringify({ ...data, _v: Date.now(), sync: { due: false, everyMin: 30, passwordSet: acct.savedPassword }, eclass: { connected: acct.eclass.connected, expired: false, aiConfigured: true } }));
  if (path === '/api/account') return JSON.parse(JSON.stringify(acct));
  if (path === '/api/account/forget-password') { acct.savedPassword = false; return { ok: true, savedPassword: false }; }
  if (path === '/api/account/delete') return { ok: true, deleted: true };
  if (path === '/api/eclass/disconnect') { acct.eclass = { connected: false }; return { ok: true }; }
  if (path === '/api/eclass/connect') {
    if (PS.get('connect') === 'needs') return { ok: false, status: 'needs_password' };
    if (PS.get('connect') === 'loading') return { ok: true, status: 'eclass_loading', continue: true, privateSync: { status: 'eclass_loading', message: 'Loading assignments…' } };
    return { ok: true, status: 'otp_needed', otpExpiresAt: new Date(Date.now() + 590e3).toISOString(), privateSync: { status: 'otp_needed', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() } };
  }
  if (path === '/api/otp') {
    const c = String(body.code || '');
    if (c === '000000') { fails++; const left = Math.max(0, 3 - fails); if (!left) return { ok: false, stopped: true, error: 'Three codes were not accepted. Connection stopped for safety.' }; return { ok: false, wrong: true, left, error: 'Wrong or already-used code. Wait for the next code and enter it.' }; }
    if (c === '111111') return { ok: false, again: true, error: 'Code accepted. E-class asks for one more code: wait for the next code and enter it.', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() };
    acct.eclass = { connected: true, until: new Date(Date.now() + 12 * 36e5).toISOString() };
    return { ok: true, continue: true, privateSync: { status: 'eclass_loading', message: 'Loading courses…' } };
  }
  if (path === '/api/sync/continue') { acct.eclass = { connected: true, until: new Date(Date.now() + 12 * 36e5).toISOString() }; return { ok: true, done: true, status: 'ok', privateSync: { status: 'ok', lastSynced: new Date().toISOString() } }; }
  if (path === '/api/state') { if (typeof body.paused === 'boolean') data.state.paused = body.paused; Object.assign(data.state.alerts, body.alerts || {}); return { ok: true, state: JSON.parse(JSON.stringify(data.state)) }; }
  if (path === '/api/logout') return { ok: true };
  if (path === '/api/login') {
    await new Promise(r => setTimeout(r, 650));
    if (body.password === 'demo') { fails = 0; return { ok: true, token: 'demo', exp: new Date(Date.now() + (body.keep ? 30 * 864e5 : 432e5)).toISOString(), keep: !!body.keep, savedPassword: !!body.keep, eclass: { connected: acct.eclass.connected }, portal: { items: data.items.portal.length } }; }
    fails++;
    const retryAt = new Date(Date.now() + 15 * 6e4).toISOString();
    if (fails >= 5) { fails = 0; const e = new Error('locked'); e.status = 429; e.body = { error: 'locked', retryAt, retryInSec: 900, fails: 5 }; throw e; }
    const e = new Error('wrong'); e.status = 401; e.body = { error: 'wrong', retryAt, retryInSec: 900, fails, attemptsLeft: 5 - fails }; throw e;
  }
  if (path === '/api/sync') {
    if (PS.get('needs_password') || (body.password != null && body.password === '')) { data.state.privateSync = { status: 'needs_password' }; return { ok: false, status: 'needs_password', privateSync: data.state.privateSync }; }
    if (body.password) { data.state.privateSync = { status: 'ok', lastSynced: new Date().toISOString() }; return { ok: true, status: 'ok', privateSync: data.state.privateSync }; }
    if (PS.get('ps')) return { ok: true, privateSync: data.state.privateSync };
    data.state.privateSync = { ...data.state.privateSync, status: 'requested' }; return { ok: true, privateSync: data.state.privateSync };
  }
  if (path === '/private/eclass-submit') { const e = new Error('not_ready'); e.status = 501; throw e; }
  if (path === '/api/contacts') { if (body && body.contacts) return { ok: true, contacts: body.contacts }; return { ok: true, contacts: [] }; }
  if (path === '/api/applock' && !(body && (body.pin || body.current))) return demoLockPublic();
  if (path === '/api/applock') {
    const pin = String(body.pin || '');
    if (!/^\d{4}$/.test(pin)) { const e = new Error('invalid'); e.status = 400; e.body = { ok: false, error: 'invalid' }; throw e; }
    if (demoLock.enabled && demoLock.pin && String(body.current || body.old || '') !== demoLock.pin) { const e = new Error('wrong'); e.status = 401; e.body = { ok: false, error: 'wrong', remaining: Math.max(0, 5 - (demoLock.fails || 0)) }; throw e; }
    demoLock = { enabled: true, bio: !!(body.bio || demoLock.bio), pin, fails: 0 };
    demoMe.applock = demoLockPublic();
    return { ok: true, ...demoLockPublic() };
  }
  if (path === '/api/applock/disable') {
    if (!demoLock.enabled) return { ok: true, ...demoLockPublic() };
    if (String(body.pin || body.current || '') !== demoLock.pin) { const e = new Error('wrong'); e.status = 401; e.body = { ok: false, error: 'wrong' }; throw e; }
    demoLock = { enabled: false, bio: false, pin: '', fails: 0 }; demoMe.applock = demoLockPublic();
    return { ok: true, ...demoLockPublic() };
  }
  if (path === '/api/applock/unlock') {
    if (!demoLock.enabled) return { ok: true, ...demoLockPublic() };
    if (String(body.pin || '') !== demoLock.pin) {
      demoLock.fails = (demoLock.fails || 0) + 1;
      if (demoLock.fails >= 5) {
        demoLock = { enabled: false, bio: false, pin: '', fails: 0 }; demoMe.applock = demoLockPublic(); demoMe.signedIn = false;
        const e = new Error('applock_locked'); e.status = 403; e.body = { ok: false, error: 'applock_locked', requireLogin: true }; throw e;
      }
      const e = new Error('wrong'); e.status = 401; e.body = { ok: false, error: 'wrong', remaining: 5 - demoLock.fails }; throw e;
    }
    demoLock.fails = 0; if (typeof body.bio === 'boolean') demoLock.bio = body.bio;
    demoMe.applock = demoLockPublic();
    return { ok: true, ...demoLockPublic() };
  }
  if (path === '/api/applock/bio') {
    if (!demoLock.enabled) { const e = new Error('not_enabled'); e.status = 400; e.body = { ok: false, error: 'not_enabled' }; throw e; }
    demoLock.bio = !!body.bio; demoMe.applock = demoLockPublic();
    return { ok: true, ...demoLockPublic() };
  }
  return { ok: true, throttled: true };
};
})();
