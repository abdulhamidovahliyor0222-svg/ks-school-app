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
  const full = [headFlag, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--window-size=390,844', '--virtual-time-budget=3500', ...args, url];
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
  ['gate', 'shot=1', ['@kyungsung_updates_ali_bot', 'Unofficial app', 'Telegram']],
  ['consent', 'consent', ['Your campus,', 'What we store', 'I am 14 or older', 'Agree &amp; continue', 'Unofficial · not affiliated with Kyungsung University']],
  ['login', 'tab=login', ['Sign in with your', 'Kyungsung portal', 'Stay signed in', '30 days', 'Unofficial app']],
  ['login lock', 'tab=login&lock=900', ['Try again in 1', 'Sign-in is paused to protect your Kyungsung account', 'Reset on portal.ks.ac.kr']],
  ['connect start', 'tab=connect', ['Connect e-class once', 'Authenticator', 'never sees or stores', 'Skip for now']],
  ['connect otp', 'tab=connect&cstep=otp', ['Enter your 6-digit code', 'Request a new code', 'Three wrong codes']],
  ['connect done', 'tab=connect&cstep=done', ['E-class connected', 'Open my timetable']],
  ['account', 'tab=account', ['Account &amp; privacy', 'Saved password', 'Connect e-class', 'Privacy notice', 'Delete my account &amp; data']],
  ['privacy sheet', 'tab=account&open=privacy', ['Privacy notice · v2026-11-09', 'What is never stored', 'TOTP seeds']],
  ['delete sheet', 'tab=account&open=delete', ['Delete my account &amp; data', 'Type DELETE to confirm', 'one-way hash']],
  ['more', 'tab=more', ['Account &amp; privacy', 'Unofficial · not affiliated with Kyungsung University']],
  ['updates', 'tab=updates', ['Everything in one feed']],
];
for (const [name, q, xs] of S) {
  console.log('\nDOM', name);
  const t = dom(q, 'dark', name !== 'gate');
  has(t, name, ...xs.filter(Boolean));
  clean(t, name);
  if (name === 'connect otp') ok((t.match(/class="otpbox"/g) || []).length === 6, 'connect otp: six digit boxes');
  if (name === 'gate') hasNot(t, name, 'Account &amp; privacy');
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
