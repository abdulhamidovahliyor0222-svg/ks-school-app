// UI checks for the current app shell. Logic tests run always; DOM checks and
// screenshots run when a local Chrome/Chromium is available (set CHROME_BIN).
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('  FAIL', m); } else console.log('  ok  ', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- logic.js (no browser) ----------
console.log('\nlogic.js');
const src = fs.readFileSync('public/logic.js', 'utf8');
const ctx = { console, Date, Math, JSON };
vm.createContext(ctx);
vm.runInContext(src + '\n;globalThis.__L = { score: typeof score === "function" ? score : null, level: typeof level === "function" ? level : null, gpa: typeof gpa === "function" ? gpa : null, fmtDue: typeof fmtDue === "function" ? fmtDue : null };', ctx);
ok(typeof ctx.__L === 'object', 'logic.js evaluates without throwing');
ok(!/password|otp|secret|token/i.test(src.replace(/\/\/.*/g, '')), 'logic.js contains no credential handling');
if (ctx.__L.score) ok(typeof ctx.__L.score(10, 3) === 'number', 'score() returns a number');
if (ctx.__L.gpa) ok(ctx.__L.gpa([{ score: 'A+', credits: '3' }]) >= 0, 'gpa() handles a graded course');
const GL = ctx.KSL;
ok(!!GL, 'KSL is exported');
if (GL) {
  ok(GL.creditCategory('기초교양') === 'genedBasic' && GL.creditCategory('선택교양') === 'genedElective' && GL.creditCategory('학부기초') === 'majorFound' && GL.creditCategory('전공') === 'major' && GL.creditCategory('자유선택') === 'elective', 'credit categories map');
  ok(GL.countsAsEarned('A+ · 4.5') && GL.countsAsEarned('P') && GL.countsAsEarned('B0') && !GL.countsAsEarned('F') && !GL.countsAsEarned('86/100'), 'only completed passing grades count as earned');
  ok(GL.graduationRules('ks').total === 130 && GL.graduationRules('ks').tracks[0].categories.major === 54, 'Kyungsung default is 130, with 2023 general-major category split');
  ok(GL.graduationRules('pnu').total == null, 'other universities have no prefilled total');
  const plan = GL.graduationPlan({ earned: 114, required: 130, planned: 16, pace: 15 });
  ok(plan.remaining === 16 && plan.moreSemesters === 0 && Math.round(plan.pct) === 88, '16 credits this semester finishes a 114/130 plan');
  const plan2 = GL.graduationPlan({ earned: 90, required: 130, planned: 15, pace: 15 });
  ok(plan2.afterThis === 25 && plan2.moreSemesters === 2, '25 credits after this semester is two more terms at 15');
  const perf = GL.performance([
    { type: 'attendance', tab: 'portal', title: 'Now', course: 'Now', date: '2026-2', status: 'present 1 · late 0 · left early 0 · absent 0' },
    { type: 'grade', tab: 'portal', title: 'GPA 2025-2', label: 'term', score: '3.8', credits: '15', date: '2025-2' },
    { type: 'grade', tab: 'portal', title: 'Old', course: 'Old', score: 'A+', credits: '3', date: '2025-2', category: '전공' },
    { type: 'grade', tab: 'portal', title: 'Fail', course: 'Fail', score: 'F', credits: '3', date: '2025-2', category: '전공' }
  ]);
  ok(perf.earned === 15, 'term confirmed credits are preferred for the earned total');
  ok(perf.earnedByCat && perf.earnedByCat.major === 3, 'failed courses are excluded from the category tally');
  // Deterministic timetable/KST date checks (no dependency on the machine clock).
  const tz = GL.kstNow(Date.UTC(2026, 10, 11, 15, 30)); // 2026-11-12 00:30 KST
  ok(tz.date === '2026-11-12' && tz.day === 'thu' && tz.mins === 30, 'KST day rolls over at midnight');
  ok(GL.parseDate('2026-11-12').getTime() === Date.parse('2026-11-12T23:59:00+09:00'), 'a date-only timetable day ends at 23:59 KST');
  ok(GL.dayKey('화') === 'tue' && GL.dayKey('Wednesday') === 'wed', 'Korean and English weekday labels map');
  const tt = GL.timetable([{ type: 'timetable', course: 'Linear Algebra', day: '월', start: '09:00', end: '10:30' }]);
  ok(tt.length === 1 && tt[0].dk === 'mon' && tt[0].s === 540 && tt[0].e === 630, 'timetable keeps weekday and period minutes');
  const nx = GL.nextClass(tt, Date.UTC(2026, 10, 9, 0, 30)); // Mon 09:30 KST
  ok(nx && nx.dk === 'mon' && nx.live === true, 'next class is live during its period');
  const soon = GL.nextClass(tt, Date.UTC(2026, 10, 8, 23, 35)); // Mon 08:35 KST
  ok(soon && soon.live === false && soon.inMin === 25, 'next class reports 25 minutes until start');
}



// ---------- static checks: design tokens, contrast, a11y, sizes ----------
console.log('\nstatic: tokens + a11y');
const htmlSrc = fs.readFileSync('public/index.html', 'utf8');
const cssSrc = fs.readFileSync('public/app.css', 'utf8');
const tokSrc = fs.readFileSync('public/tokens.css', 'utf8');
const appSrc = fs.readFileSync('public/app.js', 'utf8');
const enSrc = JSON.parse(fs.readFileSync('locales/en.json', 'utf8'));
const uzSrc = JSON.parse(fs.readFileSync('locales/uz.json', 'utf8'));
const ruSrc = JSON.parse(fs.readFileSync('locales/ru.json', 'utf8'));
ok(!/maximum-scale/.test(htmlSrc), 'viewport allows pinch-zoom (no maximum-scale)');
ok(/href="\/tokens\.css/.test(htmlSrc), 'the design token theme is loaded before app.css');
ok(/id="sr"[^>]*aria-live="polite"/.test(htmlSrc), 'a dedicated status region is announced');
ok(!/id="view"[^>]*aria-live/.test(htmlSrc), 'the whole view is not one aria-live region');
ok(/aria-labelledby="sheetTitle"/.test(htmlSrc) && /id="sheet"[^>]*tabindex="-1"/.test(htmlSrc), 'the sheet is a labelled, focusable dialog');
ok(!/wght@[^"']*900/.test(htmlSrc), 'the unused 900 font weight is not requested');
ok(/--color-accent-mint-text:#007A5C/i.test(tokSrc), 'audited mint text #007A5C is in the theme');
ok(/--color-warning:#9A5C00/i.test(tokSrc) && /--color-success:#0A7F58/i.test(tokSrc), 'audited warning/success values are in the theme');
ok(/--color-danger:#C21E43/i.test(tokSrc) && /--color-info:#2459D6/i.test(tokSrc), 'audited danger/info values are in the theme');
ok(/--color-brand-pink-strong:#C92A74/i.test(tokSrc) && /--gradient-brand:[^;]*pink-strong/.test(tokSrc), 'brand gradient ends on the audited #C92A74');
ok(!/#7B3FE4|#FF5FA2|#FF5C7A|rgba\(123,63,228/i.test(cssSrc), 'app.css uses tokens instead of brand hex/rgba literals');
ok(/button:focus-visible/.test(cssSrc), 'every button gets a visible focus ring');
ok(/\.ko,\[lang="ko"\]\{[^}]*keep-all/.test(cssSrc), 'Korean originals use the Korean font stack and keep-all');
ok(!/transition:all/.test(cssSrc), 'no transition:all (explicit properties only)');
ok(!/font-size:(9|10|10\.5)px/.test(cssSrc), 'no text smaller than 11px');
ok(/\.act\{[^}]*height:44px/.test(cssSrc) && /\.iconbtn\{[^}]*height:44px/.test(cssSrc), 'action + icon buttons are 44px tap targets');
ok(/\.calh button\{[^}]*height:44px/.test(cssSrc) && /\.seg button\{[^}]*height:44px/.test(cssSrc) && /\.chip\{[^}]*height:44px/.test(cssSrc), 'calendar, segmented and chip controls are 44px');
ok(/\(first \|\| \$\('#sheet'\)\)\.focus/.test(appSrc), 'opening a sheet moves focus into it');
ok(/back\.focus\(\{ preventScroll: true \}\)/.test(appSrc), 'closing a sheet returns focus to the opener');
ok(/key === 'Escape'/.test(appSrc), 'Escape closes the sheet');
ok(/lang="ko"/.test(appSrc), 'Korean originals are marked lang="ko"');
ok(/tx\('login\.foot'/.test(appSrc) && /tx\('login\.policy'/.test(appSrc), 'sign-in footer and policy copy come from the shared locale');
ok(/#i-caret-right|#i-house/.test(htmlSrc), 'Phosphor icon sprite is inlined in the shell');
ok(/j\.hard/.test(appSrc), 'the sign-in screen handles the hard-stop response');
ok(uzSrc.home.kickerEvening !== enSrc.home.kickerEvening && ruSrc.home.kickerEvening !== enSrc.home.kickerEvening, 'the evening greeting is translated in uz and ru');
ok(!/['"`]Good (morning|afternoon|evening)/.test(appSrc), 'greetings are not hard-coded in app.js');
ok(/const API_TIMEOUTS = \{[^}]*'\/api\/sync': 60000/.test(appSrc), 'portal sync gets a longer client timeout than the old flat 15s');
ok(/id="gradPlan"/.test(appSrc) && /grades\.gradPlanTitle/.test(appSrc), 'the credit calculator lives in a contained planner');
ok(/illo\('school', 96\)/.test(appSrc) && !/HOME_ILLO = `<div class="illo">\$\{illo\('waving_hand'/.test(appSrc), 'home hero uses the campus illustration');
ok(/const soon = !nx\.live && cd < 120/.test(appSrc) && /next-when/.test(appSrc), 'the next-class chip includes an in-min countdown');
ok(/\.btnrow\.sheet-actions \.btn\{[^}]*white-space:nowrap/.test(cssSrc) && /overflow-wrap:normal/.test(cssSrc), 'class sheet action labels stay on one line');
ok(/connect\.requestExpires/.test(appSrc) && /connect\.afterExpiry/.test(appSrc), 'the code ring is labeled as the request expiry');
ok(/S\.view !== 'more' && S\.data && ec\.connected === false/.test(appSrc), 'More keeps a single Connect e-class entry');
ok(/class="stack tab-clear"/.test(appSrc) && /class="wrap tab-clear"/.test(appSrc), 'home and attendance clear the tab bar');
ok(/#confetti\{[^}]*z-index:30/.test(cssSrc) && /\.connect \.cx-top,\.connect \.btn[\s\S]{0,240}z-index:40/.test(cssSrc), 'the e-class success button paints above confetti');
ok(/\.login,\.consent\{[^}]*max-height:100dvh/.test(cssSrc) && /\.consent \.c-agree\{[^}]*flex:none/.test(cssSrc), 'sign-in and consent controls stay inside the viewport');
ok(/gradCatNoSplit/.test(appSrc) && /showReqsOnly/.test(appSrc), 'a missing category split is labeled instead of drawn as zero progress');
ok(/--tab-clearance:calc\(var\(--nav-bar\) \+ var\(--nav-float\) \+ var\(--safe\)/.test(cssSrc) && /100dvh - var\(--nav-bar\) - var\(--nav-float\) - var\(--safe\)/.test(cssSrc), 'tab stacks clear the measured tab bar and safe area');

// ---------- browser ----------
const findChrome = () => {
  let cached = [];
  try { cached = fs.globSync(".cache/chrome/**/chrome").map(p => path.resolve(p)); } catch { }
  const list = [process.env.CHROME_BIN, ...cached, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const c of list) { const p = c.includes('/') && !path.isAbsolute(c) ? path.resolve(c) : c; try { execFileSync(p, ['--version'], { stdio: 'ignore' }); return p; } catch { } }
  return null;
};
const CHROME = findChrome();
if (!CHROME) {
  console.log('\nSKIP DOM + screenshots: no Chrome/Chromium found (set CHROME_BIN). Logic tests still ran.');
  console.log(`\n${checks - fails}/${checks} checks passed`);
  process.exit(fails ? 1 : 0);
}
console.log('\nbrowser:', CHROME);

const PORT = 8799, DIR = 'public';
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', DIR], { stdio: 'ignore' });
await sleep(800);
let headFlag = '--headless=new';
const chrome = (args, q, theme = 'dark', demo = true) => {
  const url = `http://127.0.0.1:${PORT}/?${demo ? 'demo=1&' : ''}shot=1&${q}&theme=${theme}`;
  const full = [headFlag, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--window-size=390,844', '--virtual-time-budget=5000', ...args, url];
  try { return execFileSync(CHROME, full, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch (e) {
    if (headFlag === '--headless=new') { headFlag = '--headless'; return chrome(args, q, theme); }
    throw e;
  }
};
const dom = (q, theme, demo = true) => chrome(['--dump-dom'], q, theme, demo);
const has = (t, name, ...xs) => { for (const s of xs) ok(t.includes(s), `${name}: contains ${JSON.stringify(s)}`); };
const hasNot = (t, name, s) => ok(!t.includes(s), `${name}: does not contain ${JSON.stringify(s)}`);
const clean = (t, name) => ok(!/undefined|NaN|\[object Object\]/.test(t), `${name}: no undefined/NaN`);

const S = [
  ['gate', 'shot=1', ['@korean_universities_bot', 'Unofficial app', 'Telegram']],
  ['picker', 'tab=picker', ['Choose your university', 'Kyungsung University', 'Ready', 'Coming soon', 'Notify me']],
  ['consent', 'consent', ['Your data, your call', 'What we store', 'I am 14 or older', 'Agree &amp; continue', 'Unofficial · not run or endorsed by any university']],
  ['login', 'tab=login', ['Sign in with your', 'Kyungsung University portal', 'Stay signed in', '30 days', 'Unofficial app']],
  ['login lock', 'tab=login&lock=900', ['Try again in 1', 'Sign-in is paused to protect your Kyungsung University account', 'Reset on portal.ks.ac.kr']],
  ['connect start', 'tab=connect', ['Connect e-class once', 'Authenticator', 'never sees or stores', 'Skip for now']],
  ['connect otp', 'tab=connect&cstep=otp', ['Enter your 6-digit code', 'Request a new code', 'Three wrong codes']],
  ['connect done', 'tab=connect&cstep=done', ['E-class connected', 'Open my timetable']],
  ['account', 'tab=account', ['Account &amp; privacy', 'Saved password', 'Connect e-class', 'Privacy notice', 'Delete my account &amp; data', 'Minjun']],
  ['privacy sheet', 'tab=account&open=privacy', ['Privacy notice · v2026-11-09', 'What is never stored', 'TOTP) seeds']],
  ['delete sheet', 'tab=account&open=delete', ['Delete my account &amp; data', 'Type DELETE to confirm', 'one-way hash']],
  ['more', 'tab=more', ['Account &amp; privacy', 'Unofficial · not run or endorsed by any university']],
  ['updates', 'tab=updates', ['Notices from portal &amp; e-class', 'Campus IT services will pause', '2026-2학기 기말고사', 'Translated']],
  ['notice translated', 'tab=updates&open=item:tr', ['Campus IT services will pause', 'exact window is in the original post', '>Translated<', '네트워크 장비', 'Hide original', 'Original', 'Open original']],
  ['notice raw', 'tab=home&open=item:raw', ['2026-2학기 기말고사 일정 안내', 'full text', 'Open original']],
  ['attendance', 'tab=attendance', ['Korean Language II', 'tab-clear']],
  ['home', 'tab=home', ['Due soon', 'New for you', 'Refresh my data', 'Connect e-class', 'Minjun', 'Invite classmates']],
  ['more', 'tab=more', ['Account &amp; privacy', 'Connect e-class', 'Refresh my data', 'Unofficial · not run or endorsed by any university', 'Invite friends', '2 joined', 'Campus starter']],
  ['invite', 'tab=invite', ['Invite friends', 'Share on Telegram', 'Copy link', 'QR code', 'Milestones', 'Campus starter', 'friends joined', 'What friends see']],
  ['invite qr', 'tab=invite&open=invite-qr', ['Scan to join Korean Universities', 'Copy link']],
  ['grades', 'tab=grades', ['Career Exploration', 'Att 100%', 'Independent Study', 'Not graded yet']],
  ['class sheet', 'tab=home&open=cls:p2', ['Linear Algebra', 'Bldg 30 · Room 702']],
  ['timetable', 'tab=timetable&seg=week', ['Bldg 30 · Room 702', 'Bldg 9 · Room 301']],
  ['refresh busy', 'tab=refresh&rs=busy&open=refresh:busy', ['Refresh my data', 'Refreshing your data', 'Loading e-class']],
];
for (const [name, q, xs] of S) {
  console.log('\nDOM', name);
  const t = dom(q, 'dark', name !== 'gate');
  has(t, name, ...xs.filter(Boolean));
  clean(t, name);
  if (name === 'connect otp') {
    ok((t.match(/class="otpbox"/g) || []).length === 6, 'connect otp: six digit boxes');
    ok(/Request expires in \d+:\d+/.test(t), 'connect otp: ring reads request expires');
    ok(!/data-ctext[^>]*>\d+:\d+</.test(t), 'connect otp: ring is not a bare clock');
    has(t, name, 'Codes change every 30 seconds', 'After that, ask for a new code');
  }
  if (name === 'home') {
    ok(/\/img\/fluent\/school\.png/.test(t), 'home: campus illustration');
    ok(!/waving_hand/.test(t), 'home: waving hand is not the hero');
    ok(/class="stack tab-clear"/.test(t), 'home: content clears the tab bar');
  }
  if (name === 'more') ok((t.match(/Connect e-class/g) || []).length === 1, 'more: a single Connect e-class entry');
  if (name === 'class sheet') ok(/sheet-actions/.test(t) && />Assignments</.test(t), 'class sheet: Assignments label is one string');
  if (name === 'notice raw') ok(!/>Translated</.test(t), 'untranslated notice has no Translated badge');
  if (name === 'gate') hasNot(t, name, 'Account &amp; privacy');
  if (name === 'home' || name === 'more') hasNot(t, name, 'E-class AI');
  if (name in {home:1, more:1, account:1, invite:1, 'invite qr':1, grades:1, 'class sheet':1}) hasNot(t, name, 'Akhliyor');
}
{
  console.log('\nDOM gate hides nav');
  const t = dom('shot=1', 'dark', false);
  ok(/id="nav"[^>]*display:\s*none/.test(t), 'gate: bottom nav hidden');
  if (!/id="nav"[^>]*display:\s*none/.test(t)) console.log(t.match(/<nav[^>]*>/g));
}

// ---------- screenshots ----------
console.log('\nscreenshots');
fs.mkdirSync('shots', { recursive: true });
const shots = [
  ['consent', 'consent'], ['login', 'tab=login'], ['login-lock', 'tab=login&lock=900'],
  ['connect-start', 'tab=connect'], ['connect-otp', 'tab=connect&cstep=otp'], ['connect-done', 'tab=connect&cstep=done'],
  ['account', 'tab=account'], ['privacy', 'tab=account&open=privacy'], ['delete', 'tab=account&open=delete'],
  ['home', 'tab=home'], ['more', 'tab=more'], ['refresh-busy', 'tab=refresh&rs=busy&open=refresh:busy'],
  ['home-connected', 'tab=home&eclass=1'],
  ['home-friend', 'tab=home'], ['invite', 'tab=invite'], ['invite-qr', 'tab=invite&open=invite-qr'],
  ['class-sheet', 'tab=home&open=cls:p2'], ['grades', 'tab=grades'], ['invite-prompt', 'tab=home&prompt=1'],
];
for (const [name, q] of shots) for (const theme of ['light', 'dark']) {
  const p = `shots/${name}-${theme}.png`;
  chrome([`--screenshot=${p}`], q, theme);
  ok(fs.existsSync(p) && fs.statSync(p).size > 8000, `shot ${p} (${fs.existsSync(p) ? fs.statSync(p).size : 0} bytes)`);
}

srv.kill();
console.log(`\n${checks - fails}/${checks} checks passed`);
if (fails) { console.log('UI TESTS FAILED'); process.exit(1); }
console.log('UI TESTS PASSED');
