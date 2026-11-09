// UI tests: pure logic (logic.js) + rendered DOM of every screen in headless Chrome (demo data).
import fs from 'node:fs'; import vm from 'node:vm'; import { execFileSync, spawn } from 'node:child_process';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const g = {}; vm.runInNewContext(fs.readFileSync('public/logic.js', 'utf8'), { window: g, globalThis: g, module: undefined, Date, Math, String, Number, Object, Array, Set, Map, isNaN, JSON, RegExp });
const L = g.KSL;
ok(L.dayKey('화') === 'tue' && L.dayKey('Tuesday') === 'tue' && L.dayKey('목요일') === 'thu', 'dayKey en/ko');
ok(L.score('A+').gp === 4.5 && Math.round(L.score('86/100').pct) === 86 && L.score('92%').pct === 92, 'score parsing');
const C = L.courses([{ tab: 'portal', type: 'timetable', title: 'Korean Language II' }, { tab: 'portal', type: 'grade', title: 'Korean Language I', score: 'A+' }, { tab: 'eclass', type: 'grade', course: 'Data Structures (01)', title: 'Q', score: '9/10' }, { tab: 'portal', type: 'timetable', title: 'Data Structures' }]);
ok(C.list.length === 3, 'course I vs II kept apart, (01) section merged');
const now = Date.parse('2026-11-03T05:30:00Z'); // Tue 14:30 KST
const items = [
  { tab: 'portal', type: 'timetable', id: 't1', title: 'DS', day: 'Tue', start: '13:00', end: '14:15', credits: '3' },
  { tab: 'portal', type: 'timetable', id: 't2', title: 'Web', day: 'Tue', start: '15:00', end: '17:45' },
  { tab: 'portal', type: 'attendance', course: 'DS', title: 'DS', score: '13/14' },
  { tab: 'portal', type: 'attendance', course: 'Web', title: 'Web', score: '7/10' },
  { tab: 'eclass', type: 'grade', course: 'DS', title: 'Mid', score: '90/100', ts: 1 }, { tab: 'eclass', type: 'grade', course: 'DS', title: 'Q2', score: '70/100', ts: 2 },
  { tab: 'eclass', type: 'assignment', course: 'Web', title: 'HW', due: '2026-11-01 23:59', status: 'not submitted' },
  { tab: 'eclass', type: 'assignment', course: 'DS', title: 'R3', due: '2026-11-04 10:00', status: 'not submitted' },
  { tab: 'eclass', type: 'assignment', course: 'DS', title: 'R2', due: '2026-10-20 10:00', status: 'submitted' }];
const tt = L.timetable(items); const nx = L.nextClass(tt, now);
ok(nx && nx.title === 'Web' && nx.inMin === 30 && !nx.live, 'next class countdown');
const P = L.performance(items, now); const ds = P.rows.find(r => r.name === 'DS'), web = P.rows.find(r => r.name === 'Web');
ok(Math.round(ds.attPct) === 93 && ds.pct === 80 && ds.trend.join() === '90,70' && ds.risk.includes('Dropping'), 'per-course average, attendance, trend, dropping flag');
ok(web.missing.length === 1 && web.risk.some(x => /Attendance 70/.test(x)), 'missing + at-risk attendance');
ok(P.done === 1 && P.totalAsg === 3 && P.best === ds, 'summary counts');
const dl = L.deadlines(items, now); ok(dl.length === 2 && dl[0].l.level === 'over' && dl[1].l.level === 'hot', 'deadline levels');

// DOM tests in headless chrome
const srv = spawn('python3', ['-m', 'http.server', '8799', '-d', 'public'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
const dom = q => execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=390,844', '--virtual-time-budget=4000', '--dump-dom', `http://localhost:8799/?demo=1&shot=1&${q}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
try {
  let h = dom('tab=home'); ok(/Good (morning|afternoon|evening)|Up late/.test(h) && h.includes("Today's classes") && h.includes('Upcoming deadlines') && h.includes('New notices'), 'home sections render');
  ok(!/undefined|NaN/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), 'home has no undefined/NaN');
  h = dom('tab=timetable'); ok((h.match(/class="blk/g) || []).length === 7 && h.includes('class="hd'), 'week grid shows 7 sessions');
  h = dom('tab=timetable&seg=day'); ok(h.includes('class="days"'), 'day switcher');
  h = dom('tab=perf'); ok((h.match(/class="glass pc/g) || []).length >= 5 && h.includes('class="spark"') && h.includes('At risk'), 'performance cards + sparklines + flags');
  ok(h.includes('data-mail="Data Structures"'), 'email professor action on performance card');
  h = dom('tab=updates'); ok(h.includes('id="q"') && (h.match(/data-id="/g) || []).length >= 6, 'updates feed + search');
  h = dom('tab=more'); ok(['Deadlines', 'Academic calendar', 'Attendance', 'Sync', 'Settings', 'Contacts &amp; email'].every(x => h.includes(x)), 'more tiles');
  h = dom('tab=deadlines'); ok(h.includes('class="cal"') && h.includes('All upcoming'), 'deadlines calendar + list');
  h = dom('tab=contacts'); ok(h.includes('Prof. Kim') && h.includes('University offices') && h.includes('Add contact'), 'contacts list');
  h = dom('tab=more&open=mail'); ok(h.includes('prof.kim@example.ac.kr') && h.includes('결석') && h.includes('Open in my mail app') && h.includes('Share to Telegram'), 'compose prefilled with Korean absence template');
  h = dom('tab=home&empty=1'); ok(h.includes('all caught up') && h.includes('No classes today'), 'empty states');
  h = dom('tab=login'); ok(h.includes('id="lgId"') && h.includes('type="password"') && h.includes('data-act="pweye"') && h.includes('Keep me signed in') && h.includes('(30 days)') && !/logo|ks\.ac\.kr\/.*\.(png|svg)/i.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), 'sign-in screen: id, password, show/hide, keep 30d, no logo');
  h = dom('tab=login&why=session%20expired'); ok(h.includes('Your session ended'), 'sign-in expired notice');
  h = dom('tab=settings'); ok(h.includes('data-act="signout"') && h.includes('Sign out'), 'sign out in settings');
  h = dom('tab=assignments'); ok(h.includes('class="seg g4') && ['To do', 'Submitted', 'Overdue', 'All'].every(x => h.includes(x)) && h.includes('data-asg='), 'assignments list + 4 filters');
  h = dom('tab=more'); ok(h.includes('Assignments'), 'assignments tile in more');
  h = dom('tab=submit&asg=1&files=1&step=confirm'); ok(h.includes('You are about to submit to') && h.includes('Opens in e-class'), 'submit confirmation step + e-class handoff label');
  h = dom('tab=home&open=class'); ok(!/undefined|NaN/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), 'class sheet has no undefined/NaN');
  const noTg = execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=3000', '--dump-dom', 'http://localhost:8799/'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  ok(noTg.includes('Private app'), 'gate outside Telegram');
} finally { srv.kill(); }
