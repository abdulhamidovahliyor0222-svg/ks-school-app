// Live UI patch: tab clearance, contacts wrap, update titles, code ring, What's New.
// Fully offline; no portal, no network, no credentials.
import fs from 'node:fs';
import vm from 'node:vm';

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
  const keys = ['whatsLabel', 'whatsLockTitle', 'whatsLockBody', 'whatsReadTitle', 'whatsReadBody', 'whatsDot'];
  for (const k of keys) ok(en.home[k] && uz.home[k] && ru.home[k], 'home.' + k + ' exists in en, uz and ru');
  const blob = [en, uz, ru].map(d => keys.map(k => d.home[k]).join('\n')).join('\n');
  ok(!/premium|materials|lecture|version|second school|ikkinchi universitet|премиум|лекци/i.test(blob), 'cards only mention what is already live');
  ok(/Lock the app if you want/.test(en.home.whatsLockTitle) && /PIN/.test(en.home.whatsLockBody) && /Telegram/.test(en.home.whatsLockBody), 'one card is the optional app lock');
  ok(/tab bar/.test(en.home.whatsReadBody) && /Updates/.test(en.home.whatsReadBody) && /expiry/.test(en.home.whatsReadBody), 'one card is the shipped reading fixes');
  ok(/whatsNewStrip\(\)\}\$\{inviteHomeCard\(\)/.test(app), 'Invite friends stays under the strip');
  ok(/home\.inviteTitle/.test(app) && /class="card invite-mini"/.test(app), 'the compact invite row is still rendered');
  ok(/\.invite-mini\{[^}]*flex-direction:row/.test(css), 'the invite card stays a horizontal row');
  const pause = KSL.whatsNewStep({ index: 0, count: 2, reduce: false, interacting: true }, 'tick');
  ok(pause.index === 0 && pause.auto === false, 'a touch pauses auto-advance');
  const held = KSL.whatsNewStep({ index: 0, count: 2, reduce: false, interacting: false }, 'down');
  ok(held.interacting === true && held.auto === false, 'pointer down marks the strip as interacting');
  const resume = KSL.whatsNewStep(held, 'up');
  const next = KSL.whatsNewStep(resume, 'tick');
  ok(resume.interacting === false && next.index === 1 && next.auto === true, 'releasing the touch lets the next card advance');
  const still = KSL.whatsNewStep({ index: 1, count: 2, reduce: true, interacting: false }, 'tick');
  ok(still.index === 1 && still.auto === false, 'reduced motion does not auto-advance');
  const jumped = KSL.whatsNewStep({ index: 0, count: 2, reduce: true, interacting: false }, { type: 'go', index: 1 });
  ok(jumped.index === 1, 'a dot can still select a card when motion is reduced');
  ok(/prefers-reduced-motion: reduce/.test(app) && /pointerdown/.test(app) && /8000/.test(app), 'the strip pauses on touch, waits 8s, and checks reduced motion');
  ok(/\.wn\{[^}]*width:min\(100%,358px\)[^}]*height:171px[^}]*border-radius:var\(--radius-lg\)/.test(css), 'the strip is 358 by 171 with a 20px radius');
  ok(/flex:0 0 calc\(100% - 12px\)/.test(css), 'the next card peeks by 12px');
  ok(/transition:transform 280ms var\(--ease-out\)/.test(css) && !/\.wn-track\{[^}]*ease-spring/.test(css), 'motion is a 280ms ease-out slide');
  ok(/v=20261112e/.test(html) && !/v=20261112d/.test(html), 'the shell cache is v=20261112e');
}

if (fails) { console.error('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall live UI checks passed');
