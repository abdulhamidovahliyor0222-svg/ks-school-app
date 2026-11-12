// Regression tests for the 2026-11-12 audit: KST/timetable dates, faculty index cost, outbound-fetch
// budgets, initData validation, input normalization, and translated greetings.
// Fully offline; no portal, no network, no credentials.
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { verifyInitData, normalize } from './worker.js';

// Load the browser scripts exactly as the app does (they are plain IIFEs, not ESM modules).
const ctx = { console, Date, Math, JSON, Intl, Set, Map, Array, String, Number, RegExp };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('public/logic.js', 'utf8'), ctx);
const KSL = ctx.KSL;
const fctx = { console, Date, Math, JSON, Intl, Set, Map, Array, String, Number, RegExp };
vm.createContext(fctx);
vm.runInContext(fs.readFileSync('public/faculty.js', 'utf8'), fctx);
const F = fctx.KSFaculty;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- deterministic timetable / KST dates ----------
console.log('\n# timetable dates (Asia/Seoul)');
{
  const kst = KSL.kstNow(Date.UTC(2026, 10, 11, 15, 30)); // 2026-11-12 00:30 KST
  ok(kst.date === '2026-11-12' && kst.day === 'thu' && kst.mins === 30, 'KST rolls to the next day at midnight');
  ok(KSL.parseDate('2026-11-12').getTime() === Date.parse('2026-11-12T23:59:00+09:00'), 'date-only days end at 23:59 KST');
  ok(KSL.parseDate('2026-11-12 09:00').getTime() === Date.parse('2026-11-12T09:00:00+09:00'), 'dates without a zone are KST');
  ok(KSL.dayKey('화') === 'tue' && KSL.dayKey('Thursday') === 'thu', 'Korean/English weekday labels map');
  const tt = KSL.timetable([
    { type: 'timetable', course: 'Linear Algebra', day: '월', start: '09:00', end: '10:30', room: 'Bldg 30 #702' },
    { type: 'timetable', course: 'Linear Algebra', day: '수', start: '13:00', end: '14:30', room: 'Bldg 30 #702' }
  ]);
  ok(tt.length === 2 && tt[0].dk === 'mon' && tt[0].s === 540 && tt[0].e === 630, 'timetable keeps weekday and period minutes');
  const live = KSL.nextClass(tt, Date.UTC(2026, 10, 9, 0, 30)); // Mon 09:30 KST
  ok(live && live.dk === 'mon' && live.live === true, 'next class is live during its period');
  ok(KSL.left('2026-11-12T09:00:00+09:00', Date.parse('2026-11-12T10:00:00+09:00')).txt === 'Overdue', 'past deadlines are overdue');
}

// ---------- faculty matching is indexed, not O(n^2) ----------
console.log('\n# contacts / faculty matching');
{
  const people = Array.from({ length: 452 }, (_, i) => ({
    names: [`Kim Minjun ${i}`],
    email: `prof${i}@ks.ac.kr`,
    dept: 'Business',
    sources: ['directory'],
  }));
  F.setDirectory(people);
  const t0 = performance.now();
  let hits = 0;
  for (let i = 0; i < 300; i++) if (F.matchProfessorEmail(`Kim Minjun ${i}`)) hits++;
  const ms = performance.now() - t0;
  ok(hits === 300, 'every exact faculty name resolves through the index');
  ok(ms < 250, `300 lookups over 452 records stayed fast (${ms.toFixed(1)} ms)`);
  ok(F.matchProfessorEmail('Kim Minjun 999') === null, 'an unknown professor never gets a guessed email');
  F.setDirectory([
    { names: ['Kim Minjun'], email: 'a@ks.ac.kr', sources: ['directory'] },
    { names: ['Minjun Kim'], email: 'b@ks.ac.kr', sources: ['directory'] }
  ]);
  ok(F.matchProfessorEmail('Kim Minjun') === null, 'an ambiguous professor is not emailed');
  F.setDirectory([]);
}

// ---------- worker input handling ----------
console.log('\n# worker normalization + initData');
{
  const n = normalize({ source: 'portal', type: 'notice', title: '  Hi\u0000 there  ', url: 'javascript:alert(1)', desc: 'x'.repeat(2000) }, true);
  ok(n && /^Hi\s+there$/.test(n.title), 'control characters are stripped and text is trimmed');
  ok(n && n.url === '', 'javascript: URLs are dropped');
  ok(n && n.desc.length === 1000, 'long portal text is capped');
  ok(normalize({ tab: 'portal', title: 'public cannot write private' }, false) === null, 'public pushes cannot write a private tab');
  const pub = normalize({ tab: 'news', title: 'Hello', desc: 'Body text', url: 'https://example.com/n' }, false);
  ok(pub && pub.desc === 'Body text' && pub.url.includes('example.com'), 'a public notice keeps a body when the source sends one');

  const BOT = '123:AUDIT';
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 555, first_name: 'A' }) });
  const dcs = [...p.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  const sec = crypto.createHmac('sha256', 'WebAppData').update(BOT).digest();
  p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex'));
  ok((await verifyInitData(p.toString(), BOT)).ok === true, 'valid Telegram initData is accepted');
  p.set('hash', '0'.repeat(64));
  ok((await verifyInitData(p.toString(), BOT)).ok === false, 'tampered initData is rejected');
  const old = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - 90000), user: JSON.stringify({ id: 555 }) });
  const od = [...old.entries()].sort().map(([k, v]) => k + '=' + v).join('\n');
  old.set('hash', crypto.createHmac('sha256', sec).update(od).digest('hex'));
  ok((await verifyInitData(old.toString(), BOT)).ok === false, 'expired initData is rejected');
}

// ---------- client safety budgets ----------
console.log('\n# client budgets');
{
  const app = fs.readFileSync('public/app.js', 'utf8');
  ok(/API_TIMEOUTS = \{[^}]*'\/api\/sync': 60000/.test(app), '/api/sync has a 60s client budget');
  ok(/'\/api\/feed': 20000/.test(app), '/api/feed has a 20s client budget');
  ok(!/['"`]Good (morning|afternoon|evening)/.test(app), 'no hard-coded English greeting');
  const worker = fs.readFileSync('worker.js', 'utf8');
  ok(/function fetchT\([^)]*\)[\s\S]{0,200}AbortSignal\.timeout/.test(worker), 'outbound fetches use an AbortSignal timeout');
  ok(!/await fetch\(`https:\/\/api\.telegram\.org/.test(worker), 'Telegram calls never use an unbounded fetch');
  ok(/S.sub === 'compose' \|\| S.sub === 'submit'/.test(app), 'the 60s repaint skips compose and submit');
  ok(/S.contactsErr \?/.test(app) && /data-act="retrycontacts"/.test(app), 'Contacts shows an error with Retry');
  ok(/tdate\(new Date\(\+m\[1\]\)/.test(app), 'session expiry uses the localized date formatter');
}

// ---------- i18n greetings ----------
console.log('\n# i18n');
{
  const g = (o, k) => k.split('.').reduce((a, x) => a && a[x], o);
  const en = JSON.parse(fs.readFileSync('locales/en.json', 'utf8'));
  const uz = JSON.parse(fs.readFileSync('locales/uz.json', 'utf8'));
  const ru = JSON.parse(fs.readFileSync('locales/ru.json', 'utf8'));
  for (const k of ['home.kickerMorning', 'home.kickerAfternoon', 'home.kickerEvening', 'home.kickerLate']) {
    ok(g(uz, k) && g(uz, k) !== g(en, k) && g(ru, k) && g(ru, k) !== g(en, k), `${k} is translated in uz and ru`);
  }
}

console.log(fails ? `\n${fails} audit checks failed` : '\nall audit checks passed');
if (fails) process.exit(1);
