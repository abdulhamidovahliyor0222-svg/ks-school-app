// Visual QA screenshots: 375/414, Day/Night, en/uz/ru.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
import fs from 'node:fs';
import path from 'node:path';
import { t } from '../i18n.js';

const OUT = '/workspace/ks-school-multi-notes/redesign/qa-20261110';
const PORT = 8798;
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const ROOT = new URL('../', import.meta.url);

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.join(OUT, 'start'), { recursive: true });

const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', 'public'], {
  cwd: new URL('.', ROOT).pathname, stdio: 'ignore',
});
await new Promise(r => setTimeout(r, 600));

const screens = [
  ['picker', 'tab=picker'],
  ['consent', 'consent=1'],
  ['login', 'tab=login'],
  ['home', 'tab=home'],
  ['timetable', 'tab=timetable'],
  ['grades', 'tab=grades'],
  ['updates', 'tab=updates'],
  ['more', 'tab=more'],
  ['settings', 'tab=settings'],
  ['invite', 'tab=invite'],
  ['privacy', 'tab=account&open=privacy'],
];
const widths = [375, 414];
const themes = ['light', 'dark'];
const langs = ['en', 'uz', 'ru'];

// /start welcome mock (sticker + promo photo + caption + CTA)
for (const lang of langs) {
  const caption = t('bot.start', {}, lang).replace(/\n/g, '<br>');
  const cta = t('bot.openApp', {}, lang);
  const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>start ${lang}</title>
<style>
  html,body{margin:0;background:#0e1621;color:#e8eef7;font:16px/22px "Noto Sans",Inter,system-ui,sans-serif}
  .phone{max-width:375px;margin:0 auto;padding:16px 16px 32px;box-sizing:border-box}
  .row{display:flex;gap:10px;align-items:flex-start;margin:12px 0}
  .sticker{width:128px;height:128px;object-fit:contain}
  .card{flex:1;background:#182533;border-radius:16px;overflow:hidden}
  .card img.promo{width:100%;display:block}
  .cap{padding:12px 14px 8px;font:16px/22px "Noto Sans",Inter,system-ui,sans-serif;white-space:normal}
  .btn{margin:8px 14px 14px;display:block;text-align:center;background:#2ea6ff;color:#fff;font:700 15px/20px "Noto Sans",sans-serif;border-radius:10px;padding:10px 12px}
  h1{font:700 13px/16px system-ui;color:#8aa0b5;letter-spacing:.06em;text-transform:uppercase}
</style>
<body><div class="phone">
  <h1>@korean_universities_bot · /start · ${lang}</h1>
  <div class="row"><img class="sticker" src="http://127.0.0.1:${PORT}/stickers/waving_hand.webp" alt=""></div>
  <div class="card">
    <img class="promo" src="http://127.0.0.1:${PORT}/promo/share-1200x630.jpg" alt="">
    <div class="cap">${caption}</div>
    <div class="btn">${cta}</div>
  </div>
</div></body></html>`;
  fs.writeFileSync(path.join(OUT, 'start', `start-${lang}.html`), html);
}

async function shot(out, url, w, h) {
  const dir = path.join('/tmp/ku-qa-chrome', path.basename(out).replace(/[^a-z0-9._-]+/gi, '_'));
  fs.mkdirSync(dir, { recursive: true });
  const full = [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--hide-scrollbars', `--window-size=${w},${h}`, '--force-device-scale-factor=2',
    `--user-data-dir=${dir}`, '--no-first-run',
    '--virtual-time-budget=5000', `--screenshot=${out}`, url,
  ];
  try {
    await execFileAsync(CHROME, full, { timeout: 25000, maxBuffer: 1 << 20 });
    return true;
  } catch (e) {
    try {
      await execFileAsync(CHROME, full.map(a => a === '--headless=new' ? '--headless' : a), { timeout: 25000, maxBuffer: 1 << 20 });
      return true;
    } catch (e2) {
      console.error('FAIL', path.basename(out), (e2.stderr || e2.message || '').toString().slice(0, 200));
      return false;
    }
  }
}

const jobs = [];
for (const w of widths) for (const theme of themes) for (const lang of langs) for (const [name, q] of screens) {
  const file = path.join(OUT, `${name}-${w}-${theme}-${lang}.png`);
  const url = `http://127.0.0.1:${PORT}/?demo=1&shot=1&lang=${lang}&theme=${theme}&${q}`;
  jobs.push({ file, url, w, h: name === 'picker' ? 1100 : 844 });
}
for (const lang of langs) {
  jobs.push({
    file: path.join(OUT, `start-welcome-375-dark-${lang}.png`),
    url: 'file://' + path.join(OUT, 'start', `start-${lang}.html`),
    w: 375, h: 844,
  });
}

const CONC = 4;
let ok = 0, fail = 0, i = 0;
async function runOne(job) {
  const okk = await shot(job.file, job.url, job.w, job.h);
  if (okk && fs.existsSync(job.file) && fs.statSync(job.file).size > 1000) { ok++; process.stdout.write('.'); }
  else { fail++; process.stdout.write('x'); }
}
async function pool() {
  const running = new Set();
  for (const job of jobs) {
    const p = Promise.resolve().then(() => runOne(job)).finally(() => running.delete(p));
    running.add(p);
    if (running.size >= CONC) await Promise.race(running);
  }
  await Promise.all(running);
}
const t0 = Date.now();
await pool();
console.log(`\n${ok}/${jobs.length} shots in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${OUT}`);
srv.kill();
process.exit(fail ? 1 : 0);
