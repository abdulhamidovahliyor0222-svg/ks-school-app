// Round 1: first-run picker, card motion, sync steps, home order, and the client-side screen meter. Offline, no browser.
import fs from 'node:fs';
import './public/logic.js';
import { UNIVERSITIES } from './universities.js';
const KSL = globalThis.KSL;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const app = fs.readFileSync('public/app.js', 'utf8'), css = fs.readFileSync('public/app.css', 'utf8');
const loc = Object.fromEntries(['en', 'ru', 'uz'].map(l => [l, JSON.parse(fs.readFileSync(`locales/${l}.json`, 'utf8'))]));

console.log('\n# picker model');
{
  const m = KSL.pickerModel(UNIVERSITIES.map(({ id, nameEn, nameKo, region, ready }) => ({ id, nameEn, nameKo, region, ready })));
  ok(m.primary && m.primary.id === 'ks', 'the single primary card is Kyungsung');
  ok(m.others.length === UNIVERSITIES.length - 1 && m.others.every(u => !u.ready), 'every other school is behind the "another school" path (' + m.others.length + ')');
  ok(m.found.length === m.others.length, 'empty search lists all unsupported schools');
  ok(KSL.pickerModel(UNIVERSITIES, 'pusan').found.some(u => u.id === 'pnu') && KSL.pickerModel(UNIVERSITIES, '부산대').found.some(u => u.id === 'pnu'), 'search matches English and Korean names');
  ok(!KSL.pickerModel(UNIVERSITIES, 'kyungsung').found.some(u => u.id === 'ks'), 'the supported school never appears in the waitlist list');
  ok(KSL.pickerModel([], 'x').primary === null && KSL.pickerModel(null).found.length === 0, 'empty catalog is safe');
}

console.log('\n# picker UI wiring');
{
  const fn = app.slice(app.indexOf('function showPicker('), app.indexOf('function showConsent('));
  ok(/class="uni-hero/.test(fn) && /data-pickuni="\$\{esc\(m\.primary\.id\)\}"/.test(fn), 'first view renders one big school card that picks on a single tap');
  ok(/data-act="pickother"/.test(fn) && /picker\.otherLink/.test(fn), 'an "I’m at another school" link opens the rest');
  const first = fn.slice(fn.indexOf('if (!P.other)'), fn.indexOf('} else {'));
  ok(!/pickerRowsHtml|uniQ|uni-row/.test(first), 'the first view lists no other schools and has no search box');
  ok(/picker\.otherNote/.test(fn) && /picker\.notSupported/.test(app) && /picker\.joinWaitlist/.test(app) && /data-notifyuni=/.test(app), 'other-school view says it is unsupported and offers a one-tap waitlist join');
  ok(!/data-pickuni="\$\{esc\(u\.id\)\}"/.test(fn), 'unsupported schools can never be picked as the sign-in school');
  ok(/getElementById\('uniList'\)/.test(fn) && !/setTimeout\(\(\) => showPicker/.test(fn), 'typing updates the list in place (no full re-render that drops focus)');
  ok(/track\('picker_view'\)/.test(fn) && /track\('picker_pick'/.test(app) && /track\('picker_waitlist'/.test(app) && /track\('picker_other'/.test(app), 'picker views, picks, other-school opens and waitlist joins are counted');
  ok(/if \(!P\.viewed\)/.test(fn), 'a picker view is counted once per session, not per re-render');
}

console.log('\n# card motion');
{
  const blk = css.slice(css.indexOf('/* Round 1: first-run picker'), css.indexOf('/* wide-screen layout 2026-11-16 */')).replace(/\/\*[\s\S]*?\*\//g, '');
  const round1 = css.slice(css.indexOf('/* Round 1: first-run picker'), css.indexOf('/* wide-screen layout 2026-11-16 */')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/animation:pulse 1\.2s/g, '');
  ok(!/\d(px|ms)\b|#[0-9a-fA-F]{3,8}\b/.test(round1), 'Round 1 CSS uses tokens only: no raw px, ms or hex');
  const kf = [...blk.matchAll(/@keyframes\s+\w+\{([^@]*?\}\s*)\}/g)].map(x => x[1]).join(' ');
  ok(!/(width|height|top|left|margin|padding|box-shadow|filter)\s*:/.test(kf) && /transform|opacity/.test(kf), 'keyframes animate only transform/opacity');
  const trans = [...blk.matchAll(/transition:([^;}]+)/g)].map(x => x[1]);
  ok(trans.every(t => t.split(',').every(p => /^\s*(transform|opacity)\b/.test(p))), 'transitions are limited to transform/opacity');
  ok(/@media \(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important\}\}/.test(css), 'the existing global reduced-motion switch-off still covers it');
  ok(!/pointer-events:\s*none/.test(blk.replace(/\.uni-row \.notify\[aria-disabled=true\][^\n]*/, '')) && !/\.picker[^{]*\{[^}]*pointer-events/.test(blk), 'motion never sets pointer-events:none on the card or screen');
  ok(/\.uni-hero\.pulse\{animation:uniPulse calc\(var\(--dur-base\)\*2\)[^;]*\b1 both\}/.test(blk) && /const pulse = !P\.pulsed/.test(app), 'one gentle pulse, first view only');
  const pp = app.slice(app.indexOf('async function pickPrimary'), app.indexOf('function showConsent'));
  ok(/classList\.add\('picked'\); hap\('ok'\)/.test(pp), 'tap shows the check and fires the existing hap() haptic');
  ok(/reducedMotion\(\) \? 0 : 280/.test(pp), 'with reduced motion the wait before navigating is zero');
  ok(!/disabled\s*=|pointer-events|preventDefault\(\)\s*;\s*return/.test(pp), 'the card is never disabled or overlaid while animating');
  ok(/P\.token !== tok/.test(pp), 'tapping "another school" mid-animation cancels the slide instead of fighting the user');
}

console.log('\n# sync meter');
{
  const a = KSL.syncMeter('requested', 0, 0), b = KSL.syncMeter('running', 20000, a.pct), c = KSL.syncMeter('eclass_loading', 40000, b.pct);
  ok(a.pct < b.pct && b.pct < c.pct && c.pct < 100, 'bar advances with the steps and never reaches 100 before the sync ends');
  ok(KSL.syncMeter('running', 1000, 80).pct === 80, 'the bar never moves backwards');
  ok(KSL.syncMeter('idle', 5, 0) === null, 'no meter when nothing is syncing');
  ok(!KSL.syncMeter('running', 59000).stalled && KSL.syncMeter('running', 60000).stalled, 'past 60s the sync counts as stalled');
  ok(KSL.syncMeter('running', 99999).leftS >= 5 && KSL.syncMeter('requested', 0).leftS <= 45, 'the time estimate is always positive');
  const f = app.slice(app.indexOf('function syncProgressHtml'), app.indexOf('function hero('));
  ok(/sp-retry[^>]*data-act="sync"/.test(f) && /m\.stalled \?/.test(f), 'a stalled sync shows a Retry button');
  ok(/transform:scaleX/.test(f) && /sp-eta/.test(f), 'bar is moved with transform only and a time estimate is visible');
  for (const l of ['en', 'ru', 'uz']) ok(['eta', 'stalled', 'retry'].every(k => loc[l].sync[k] && loc[l].sync[k].length), l + ': eta/stalled/retry strings exist');
}

console.log('\n# sync steps');
{
  const names = s => (KSL.syncProgress(s) || []).map(x => x.state).join();
  ok(names('requested') === 'active,todo,todo' && names('running') === 'done,active,todo' && names('eclass_loading') === 'done,done,active', 'logging in -> courses -> e-class advance with the server status');
  ok(KSL.syncProgress('ok') === null && KSL.syncProgress('idle') === null && KSL.syncProgress('otp_needed') === null && KSL.syncProgress(undefined) === null, 'no steps when nothing is syncing');
  ok(KSL.SYNC_STEPS.join() === 'login,courses,eclass', 'step order');
  for (const l of ['en', 'ru', 'uz']) {
    const s = loc[l].sync, p = loc[l].picker;
    ok(['stepLogin', 'stepLoginHint', 'stepCourses', 'stepCoursesHint', 'stepEclass', 'stepEclassHint', 'progressTitle', 'progressStep'].every(k => s[k] && s[k].length) && ['heroTitle', 'heroSub', 'continueCta', 'otherLink', 'otherTitle', 'otherNote', 'notSupported', 'joinWaitlist', 'onWaitlist', 'backToKs'].every(k => p[k] && p[k].length), l + ': every new sync/picker string exists');
  }
  ok(loc.en.sync.stepCoursesHint.length < 90 && loc.en.sync.stepEclassHint.length < 90, 'one short line per step');
  ok(/\.sync-prog/.test(css) && /syncProgressHtml\(\)\}\$\{dueCard\}/.test(app), 'the progress card is on Home');
}

console.log('\n# home order');
{
  const h = app.slice(app.indexOf('  home() {'), app.indexOf('  timetable() {'));
  const ret = h.slice(h.lastIndexOf('return hero'));
  ok(ret.indexOf('${dueCard}') > -1 && ret.indexOf('${dueCard}') < ret.indexOf('+ stats'), 'Due soon comes before the GPA / attendance / stats row');
  ok(ret.indexOf('+ stats') < ret.indexOf('${whatsNewStrip()}') && /class="stack tab-clear home-stack"/.test(ret), 'the rest keeps its order and the tab-bar clearance');
}

console.log('\n# screen meter');
{
  const sent = []; const timers = []; let fail = false;
  const mk = o => KSL.makeMeter(async c => { if (fail) throw new Error('offline'); sent.push(c); }, { setT: (f, ms) => (timers.push([f, ms]), timers.length), clearT: () => { }, ...o });
  const m = mk();
  m.track('home'); m.track('home'); m.track('home'); m.track('perf'); m.track('home');
  ok(JSON.stringify(m.pending()) === '{"home":2,"perf":1}', 'consecutive repeats of one screen (re-renders) count once');
  ok(timers.length === 1 && timers[0][1] === 60000, 'a single 60s flush timer is armed (no per-event network)');
  ok(sent.length === 0, 'nothing is sent per event');
  ok(await m.flush() === true && sent.length === 1 && sent[0].home === 2 && sent[0].perf === 1 && Object.keys(m.pending()).length === 0, 'flush sends one aggregated batch and clears it');
  ok(await m.flush() === false && sent.length === 1, 'an empty flush sends nothing');
  fail = true; m.track('more'); m.track('home');
  ok(await m.flush() === false && m.pending().more === 1 && m.pending().home === 1, 'a failed flush keeps the counts for the next try');
  fail = false; ok(await m.flush() === true && sent.at(-1).more === 1, 'and they are delivered later, once');
  const m2 = mk({ maxPending: 3 }); const before = sent.length;
  m2.track('a1'); m2.track('a2'); m2.track('a3'); await Promise.resolve(); await Promise.resolve();
  ok(sent.length === before + 1, 'hitting the buffer cap flushes one batch');
  m2.track('home', { force: true }); m2.track('home', { force: true });
  ok(m2.pending().home === 2, 'force counts repeated events (picks, waitlist joins)');
  const payload = JSON.stringify(sent);
  ok(!/uid|user|id"|token|name/i.test(payload.replace(/home|perf|more|a\d/g, '')), 'payloads carry screen names and counts only');
  ok(/fetch\('\/api\/metric'[^)]*keepalive: true/.test(app) && /visibilitychange/.test(app) && !/metric[^\n]*x-session/.test(app), 'client flushes on hide with keepalive and sends no session token');
}

console.log(fails ? '\nFAILED' : '\nOK');
