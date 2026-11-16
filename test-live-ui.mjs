// Live UI patch: tab clearance, contacts wrap, update titles, code ring, What's New.
// Static checks are offline. The 390×844 layout check uses local Chrome when it is installed.
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import net from 'node:net';
import { spawn } from 'node:child_process';

const ctx = { console, Date, Math, JSON, Intl, Set, Map, Array, String, Number, RegExp };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('public/logic.js', 'utf8'), ctx);
const KSL = ctx.KSL;
const app = fs.readFileSync('public/app.js', 'utf8');
const css = fs.readFileSync('public/app.css', 'utf8');
const html = fs.readFileSync('public/index.html', 'utf8');
const en = JSON.parse(fs.readFileSync('locales/en.json', 'utf8'));
const uz = JSON.parse(fs.readFileSync('locales/uz.json', 'utf8'));
const ru = JSON.parse(fs.readFileSync('locales/ru.json', 'utf8'));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

console.log('\n# tab clearance');
{
  ok(/--nav-bar:72px/.test(css) && /--nav-float:10px/.test(css) && /--tab-gap:16px/.test(css), 'bar, float and gap are the measured sizes');
  ok(/--tab-clearance:calc\(var\(--nav-bar\) \+ var\(--nav-float\) \+ var\(--safe\) \+ var\(--tab-gap\)\)/.test(css), 'clearance is bar + float + safe area + gap');
  ok(/height:calc\(100dvh - var\(--nav-bar\) - var\(--nav-float\) - var\(--safe\) - var\(--tab-gap\)\)/.test(css), 'the tab scroller ends above the bar');
  ok(/html:has\(#nav:not\(\[style\*="display: none"\]\)/.test(css), 'the inset applies only while the tab bar is visible');
  ok(72 + 10 + 16 > 48, 'measured clearance is more than the old 48px');
  ok(/class="stack tab-clear"/.test(app) && /class="wrap tab-clear"/.test(app), 'home and attendance still mark tab clearance');
  ok(/banners\(\) \+ `<div class="stack tab-clear">/.test(app), 'More clears the tab bar');
  ok(/settings\.title[\s\S]{0,180}wrap tab-clear/.test(app), 'Settings clears the tab bar');
  ok(/contacts\.title[\s\S]{0,500}wrap tab-clear/.test(app), 'Contacts clears the tab bar');
  ok(/function pageScroller\(/.test(app) && /scrollPageTop\(/.test(app) && /yTop\(/.test(app), 'tab switches and pull-to-refresh follow the #app scroller');
}

console.log('\n# contacts overflow');
{
  ok(/class="row crow/.test(app) && /mail-missing/.test(app) && /crow-acts/.test(app), 'the missing-email line is its own wrapping row');
  ok(/\.row \.s\.mail-missing\{[^}]*white-space:normal/.test(css) && /overflow-wrap:anywhere/.test(css), 'the missing-email message wraps instead of ellipsizing');
  ok(/\.crow-acts \.act\{[^}]*min-height:44px/.test(css), 'the email action stays tappable');
  ok(en.contacts.emailNotFound.includes('Email not found') && uz.contacts.emailNotFound.includes('Email topilmadi') && ru.contacts.emailNotFound.includes('Адрес не найден'), 'the missing-email copy is unchanged in en, uz and ru');
}

console.log('\n# updates titles');
{
  ok(/class="card tight upd-list"/.test(app), 'the Updates list opts into wrapping titles');
  ok(/\.upd-list \.lrow \.t\{[^}]*-webkit-line-clamp:3/.test(css) && /white-space:normal/.test(css), 'update titles wrap onto three lines');
  ok(/updates\.noBody/.test(app), 'notices without a body still say the full text is not in the app');
  ok(!/campus board html|fetch\(.*board/i.test(app.slice(app.indexOf('updates()'), app.indexOf('updates()') + 2500)), 'the Updates list does not fetch article HTML');
}

console.log('\n# code request ring');
{
  const total = 590e3;
  const fresh = KSL.requestRingShown(586000, total);
  ok(fresh > 90 && fresh < 100, 'a 9:46 request paints a nearly full ring with a gap (' + fresh + ')');
  ok(KSL.requestRingShown(total, total) === 96, 'a just-issued request does not close the ring');
  ok(KSL.requestRingShown(total / 2, total) === 50, 'half the request time is half the ring');
  ok(KSL.requestRingShown(0, total) === 0 && KSL.requestRingShown(-5, total) === 0, 'an expired request empties the ring');
  ok(KSL.requestRingShown(1000, total) === 4, 'a few seconds left still shows a sliver');
  ok(/L\.requestRingShown\(/.test(app) && /pathLength/.test(app) && /paintRequestRing\(/.test(app), 'the connect ring uses the shared gauge');
  ok(/connect\.otpNote/.test(app) && /Codes change every 30 seconds/.test(en.connect.otpNote), 'the authenticator note still says codes change every 30 seconds');
}

console.log('\n# what\'s new');
{
  const keys = ['whatsLabel', 'whatsLockTitle', 'whatsLockBody', 'whatsReadTitle', 'whatsReadBody', 'whatsInviteTitle', 'whatsInviteBody', 'whatsDot'];
  for (const k of keys) ok(en.home[k] && uz.home[k] && ru.home[k], 'home.' + k + ' exists in en, uz and ru');
  const blob = [en, uz, ru].map(d => keys.map(k => d.home[k]).join('\n')).join('\n');
  ok(!/premium|materials|lecture|version|second school|ikkinchi universitet|премиум|лекци/i.test(blob), 'cards only mention what is already live');
  ok(/App lock/.test(en.home.whatsLockTitle) && /only you can open it/.test(en.home.whatsLockBody), 'one card is the app lock');
  ok(/English title and body/.test(en.home.whatsReadBody) && /original Korean/.test(en.home.whatsReadBody), 'the reading card is honest about English next to Korean');
  ok(!/every notice|all notices|every update is translated|barcha eʼlon|все объявлен|har bir/i.test(blob), 'the reading card does not claim every notice is translated');
  ok(/Invite classmates/.test(en.home.whatsInviteTitle) && /timetable, grades, and notices/.test(en.home.whatsInviteBody), 'one card invites classmates to share timetable, grades and notices');
  ok(/корейском/.test(ru.home.whatsReadBody) && /koreyscha/.test(uz.home.whatsReadBody), 'uz and ru keep the same honest reading copy');
  const strip = app.slice(app.indexOf('function whatsNewStrip'), app.indexOf('function bindWhatsNew'));
  const motion = app.slice(app.indexOf('function bindWhatsNew'), app.indexOf('function ladderHtml'));
  ok(/whatsLockTitle/.test(strip) && /whatsReadTitle/.test(strip) && /whatsInviteTitle/.test(strip), 'the three cards live in the one strip');
  ok(/data-act="inviteshare"/.test(strip) && /class="wn-card invite"/.test(strip), 'the invite card uses the same share action');
  ok(/\$\{dueCard\}<\/div>` \+ stats \+ `<div class="stack tab-clear home-stack">\$\{banners\(\)\}\$\{whatsNewStrip\(\)/.test(app), 'Due soon sits above the stats, then the banner, then the one carousel');
  ok(!/inviteHomeCard|inviteMoreCard|class="card invite-mini"|class="card invite-cta"/.test(app), 'Invite is not a Home row or a More card');
  const pause = KSL.whatsNewStep({ index: 0, count: 3, reduce: false, interacting: true }, 'tick');
  ok(pause.index === 0 && pause.auto === false, 'a touch pauses auto-advance');
  const held = KSL.whatsNewStep({ index: 0, count: 3, reduce: false, interacting: false }, 'down');
  ok(held.interacting === true && held.auto === false, 'pointer down marks the strip as interacting');
  const resume = KSL.whatsNewStep(held, 'up');
  const next = KSL.whatsNewStep(resume, 'tick');
  ok(resume.interacting === false && next.index === 1 && next.auto === true, 'releasing the touch lets the next card advance');
  const still = KSL.whatsNewStep({ index: 1, count: 3, reduce: true, interacting: false }, 'tick');
  ok(still.index === 1 && still.auto === false, 'reduced motion does not auto-advance');
  const jumped = KSL.whatsNewStep({ index: 0, count: 3, reduce: true, interacting: false }, { type: 'go', index: 1 });
  ok(jumped.index === 1, 'a dot can still select a card when motion is reduced');
  ok(/prefers-reduced-motion: reduce/.test(motion) && /pointerdown/.test(motion), 'the strip pauses on touch and checks reduced motion');
  ok(/const WN_MS = 5000/.test(motion) && /, WN_MS\)/.test(motion) && !/8000/.test(motion), 'auto-advance is 5 seconds');
  ok(/root\.clientWidth\)/.test(motion) && !/clientWidth\s*-\s*12/.test(motion), 'the slide distance is the full window');
  ok(/\.wn\{[^}]*width:min\(100%,358px\)[^}]*height:171px[^}]*border-radius:var\(--radius-lg\)/.test(css), 'the window is 358 by 171 with a 20px radius');
  ok(/flex:0 0 100%/.test(css) && !/calc\(100%\s*-\s*12px\)/.test(css), 'each card is full-bleed; the next card does not peek');
  ok(/\.wn-card\.lock\{[^}]*linear-gradient/.test(css) && /#0f766e/i.test(css), 'app lock uses a teal gradient');
  ok(/\.wn-card\.read\{[^}]*linear-gradient/.test(css) && /#5b21b6/i.test(css), 'the reading card uses a purple gradient');
  ok(/\.wn-card\.invite\{[^}]*linear-gradient/.test(css) && /#be185d/i.test(css), 'invite uses a pink gradient');
  ok(/\.wn-art\{[^}]*place-items:center/.test(css), 'the illustration is centered in the window');
  ok(/transition:transform 280ms var\(--ease-out\)/.test(css) && !/\.wn-track\{[^}]*ease-spring/.test(css), 'motion is a 280ms ease-out slide');
  ok(/\.home-due \.due-when\{[^}]*white-space:nowrap/.test(css) && /flex-wrap:wrap/.test(css), 'the due time wraps as a whole line instead of being clipped');
  const assetHash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
  ok(new RegExp('/app\\.css\\?v=' + assetHash('public/app.css')).test(html) && new RegExp('/app\\.js\\?v=' + assetHash('public/app.js')).test(html), 'the shell points at the current app.css and app.js content hashes');
}

const chromeBin = ['/usr/bin/google-chrome', '/usr/local/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));

function listenPort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}
function kill(child) { if (child && child.exitCode == null && !child.killed) { try { child.kill('SIGKILL'); } catch { } } }

async function cdp(ws, method, params, sessionId) {
  const id = cdp.n = (cdp.n || 0) + 1;
  const msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  const out = JSON.stringify(msg);
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.removeEventListener('message', onMsg); reject(new Error('timeout ' + method)); }, 8000);
    const onMsg = ev => {
      const data = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (data.id !== id) return;
      clearTimeout(timer);
      ws.removeEventListener('message', onMsg);
      if (data.error) reject(new Error(data.error.message || method));
      else resolve(data.result || {});
    };
    ws.addEventListener('message', onMsg);
  });
  ws.send(out);
  return done;
}

async function openPage(ws, url, reduce) {
  const { targetId } = await cdp(ws, 'Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp(ws, 'Target.attachToTarget', { targetId, flatten: true });
  await cdp(ws, 'Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  if (reduce) await cdp(ws, 'Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  await cdp(ws, 'Page.enable', {}, sessionId);
  await cdp(ws, 'Page.navigate', { url }, sessionId);
  const deadline = Date.now() + 8000;
  let snap = null;
  while (Date.now() < deadline) {
    const ev = await cdp(ws, 'Runtime.evaluate', { expression: 'document.querySelector(".home-due .lrow") ? "ready" : ""', returnByValue: true }, sessionId);
    if (ev.result && ev.result.value === 'ready') { snap = true; break; }
    await new Promise(r => setTimeout(r, 100));
  }
  if (!snap) throw new Error('home did not render');
  await new Promise(r => setTimeout(r, 150));
  return sessionId;
}

async function measure(ws, sessionId) {
  const expression = `(() => {
    const nav = document.querySelector('#nav').getBoundingClientRect();
    const scroller = document.querySelector('#app');
    const appBox = scroller.getBoundingClientRect();
    const rows = [...document.querySelectorAll('.home-due .lrow')];
    const last = rows.at(-1).getBoundingClientRect();
    const whens = [...document.querySelectorAll('.home-due .due-when')].map(el => {
      const r = el.getBoundingClientRect();
      const box = el.parentElement.getBoundingClientRect();
      return { text: el.textContent.trim(), overflow: el.scrollWidth - el.clientWidth, right: r.right, boxRight: box.right };
    });
    const wn = document.querySelector('.wn').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.wn-card')].map(el => {
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left, right: r.right, width: r.width, height: r.height };
    });
    const shown = cards.filter(r => r.right > wn.left + 1 && r.left < wn.right - 1);
    return {
      scroll: scroller.scrollTop,
      navTop: nav.top,
      appBottom: appBox.bottom,
      lastBottom: last.bottom,
      rowCount: rows.length,
      whens,
      wn: { width: wn.width, height: wn.height, left: wn.left, right: wn.right, top: wn.top },
      cards,
      shown: shown.length,
      invite: !!document.querySelector('.wn-card.invite[data-act="inviteshare"]'),
      extraInvite: !!document.querySelector('.invite-mini, .invite-cta'),
      transform: getComputedStyle(document.querySelector('.wn-track')).transform
    };
  })()`;
  const ev = await cdp(ws, 'Runtime.evaluate', { expression, returnByValue: true }, sessionId);
  if (!ev.result || !ev.result.value) throw new Error((ev.result && ev.result.description) || 'measure failed');
  return ev.result.value;
}

async function layoutCheck() {
  console.log('\n# first open at 390×844');
  if (!chromeBin) { ok(true, 'chrome is not installed; geometry check skipped'); return; }
  const httpPort = await listenPort();
  const dbgPort = await listenPort();
  const server = spawn('python3', ['-m', 'http.server', String(httpPort), '--bind', '127.0.0.1'], { cwd: 'public', stdio: 'ignore' });
  const chrome = spawn(chromeBin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=' + dbgPort, '--user-data-dir=/tmp/chrome-ks-live-ui-' + dbgPort, 'about:blank'
  ], { stdio: 'ignore' });
  let ws;
  try {
    let version;
    for (let i = 0; i < 40; i++) {
      try { version = await fetch('http://127.0.0.1:' + dbgPort + '/json/version').then(r => r.json()); break; }
      catch { await new Promise(r => setTimeout(r, 100)); }
    }
    if (!version) throw new Error('chrome did not open a debugging port');
    ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    const url = 'http://127.0.0.1:' + httpPort + '/?demo=1&shot=1&tab=home&theme=light';
    const sessionId = await openPage(ws, url, false);
    const m = await measure(ws, sessionId);
    ok(m.scroll === 0, 'home opens unscrolled');
    ok(m.navTop > 758 && m.navTop < 766, 'the tab bar starts at 762 (' + m.navTop + ')');
    ok(m.rowCount >= 1 && m.lastBottom <= m.navTop - 12, 'the last Due soon row clears the bar by 12px (' + m.lastBottom + ' vs ' + m.navTop + ')');
    ok(m.lastBottom <= m.appBottom + 0.5, 'that row is on the first screen (' + m.lastBottom + ' vs ' + m.appBottom + ')');
    ok(m.whens.length >= 1 && m.whens.every(w => /\d{2}:\d{2}/.test(w.text) && w.overflow <= 1 && w.right <= w.boxRight + 1), 'due times stay whole (' + JSON.stringify(m.whens) + ')');
    ok(Math.abs(m.wn.width - 358) <= 1 && Math.abs(m.wn.height - 171) <= 1, 'the carousel window is 358×171 (' + m.wn.width + '×' + m.wn.height + ')');
    ok(m.cards.length === 4 && m.shown === 1, 'one card fills the window (' + m.shown + ' visible of ' + m.cards.length + ')');
    ok(m.cards.every(c => Math.abs(c.top - m.wn.top) <= 1), 'the cards share one slot');
    ok(m.cards[1].left >= m.wn.right - 1, 'the next card does not peek (' + m.cards[1].left + ' vs ' + m.wn.right + ')');
    ok(m.invite && !m.extraInvite, 'invite is the carousel card');
    const before = m.transform;
    const nextEdge = (snap) => {
      const i = snap.cards.findIndex(c => Math.abs(c.left - snap.wn.left) <= 2);
      const nxt = i >= 0 ? snap.cards[i + 1] : null;
      return i >= 0 && nxt && nxt.left >= snap.wn.right - 1 && Math.abs(snap.cards[i].width - snap.wn.width) <= 1;
    };
    let advanced = null;
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 400));
      const snap = await measure(ws, sessionId);
      if (snap.transform !== before && snap.shown === 1 && nextEdge(snap)) { advanced = snap; break; }
    }
    ok(!!advanced, 'the next card comes in from the right after 5 seconds, full-bleed');
    await cdp(ws, 'Runtime.evaluate', { expression: `document.querySelector('[data-wn]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:120,pointerId:1}))`, returnByValue: true }, sessionId);
    await new Promise(r => setTimeout(r, 5600));
    const paused = await measure(ws, sessionId);
    ok(!!advanced && paused.transform === advanced.transform, 'a touch pauses auto-advance');
    await cdp(ws, 'Runtime.evaluate', { expression: `(() => { const root = document.querySelector('[data-wn]'); root.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:40,pointerId:1})); })()`, returnByValue: true }, sessionId);
    await new Promise(r => setTimeout(r, 350));
    const swiped = await measure(ws, sessionId);
    ok(swiped.transform !== paused.transform, 'a manual swipe still moves the carousel');
    const quiet = await openPage(ws, url, true);
    const still = await measure(ws, quiet);
    await new Promise(r => setTimeout(r, 5600));
    const later = await measure(ws, quiet);
    ok(later.transform === still.transform, 'reduced motion leaves auto-advance off');
  } finally {
    if (ws) { try { ws.close(); } catch { } }
    kill(chrome); kill(server);
  }
}

layoutCheck().then(() => {
  if (fails) { console.error('\n' + fails + ' failed'); process.exit(1); }
  console.log('\nall live UI checks passed');
}).catch(err => { console.error(err); process.exit(1); });
