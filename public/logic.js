// Pure data logic for the KS School mini app (no DOM). Shared by app.js and tests.
(function (g) {
'use strict';
const PALETTE = ['#7B61FF', '#00C2A8', '#FF7A59', '#3B9BFF', '#F25FC4', '#F4B400', '#22C55E', '#FF5F7E', '#8B5CF6', '#14B8A6'];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const KDAY = { '월': 'mon', '화': 'tue', '수': 'wed', '목': 'thu', '금': 'fri', '토': 'sat', '일': 'sun' };
const LETTER = { 'A+': 4.5, 'A0': 4.0, 'A': 4.0, 'A-': 3.7, 'B+': 3.5, 'B0': 3.0, 'B': 3.0, 'B-': 2.7, 'C+': 2.5, 'C0': 2.0, 'C': 2.0, 'C-': 1.7, 'D+': 1.5, 'D0': 1.0, 'D': 1.0, 'F': 0 };
const LETTER_PCT = { 4.5: 97, 4.0: 92, 3.7: 89, 3.5: 87, 3.0: 82, 2.7: 79, 2.5: 77, 2.0: 72, 1.7: 69, 1.5: 67, 1.0: 62, 0: 40 };

const parseDate = s => { if (!s) return null; if (s instanceof Date) return s; let x = String(s).trim().replace(/\./g, '-').replace(/-\s*$/, '').replace(/\s+/, 'T'); if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(x)) x += 'T23:59'; x = x.replace(/^(\d{4})-(\d)-/, '$1-0$2-').replace(/-(\d)T/, '-0$1T').replace(/-(\d)$/, '-0$1'); if (!/[zZ]|[+-]\d\d:?\d\d$/.test(x)) x += '+09:00'; const d = new Date(x); return isNaN(d) ? null : d; };
const dayKey = v => { const s = String(v || '').trim().toLowerCase(); if (!s) return ''; for (const k in KDAY) if (s.includes(k)) return KDAY[k]; const d = DAYS.find(d => s.startsWith(d)); return d || ''; };
const kstNow = (now = Date.now()) => { const d = new Date(now + 9 * 36e5); return { day: DAYS[(d.getUTCDay() + 6) % 7], mins: d.getUTCHours() * 60 + d.getUTCMinutes(), date: d.toISOString().slice(0, 10) }; };
const toMin = t => { const m = /(\d{1,2})[:시.](\d{2})?/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+(m[2] || 0)) : null; };
const same = (a, b) => { if (a === b) return true; if (a.length < 4 || b.length < 4) return false; const [s1, l1] = a.length < b.length ? [a, b] : [b, a]; if (!l1.includes(s1)) return false; const rest = l1.replace(s1, ''); return !/^[ivx0-9]+$/.test(rest) && !/^[ivx0-9]/.test(rest); };
const norm = s => { const t = String(s || '').toLowerCase(); const k = x => x.replace(/[^a-z0-9가-힣]/g, ''); const base = k(t.replace(/\(.*?\)|\[.*?\]/g, ''));
  // "MOOC(Career Preparation in English)": the real name is inside the brackets, so keep it when the outside is just a short prefix
  return base.length < 6 && /\(.+\)/.test(t) ? k(t) : base; };

function courseName(it) { return it.course || (['timetable', 'grade', 'attendance'].includes(it.type) && it.tab === 'portal' ? it.title : '') || ''; }

// Map every course name variant to one canonical key + colour.
function courses(items) {
  const names = [];
  const add = n => { n = String(n || '').trim(); if (n && !names.some(x => norm(x) === norm(n))) names.push(n); };
  items.filter(i => i.type === 'timetable').forEach(i => add(courseName(i)));
  items.forEach(i => add(courseName(i)));
  const canon = [];
  for (const n of names) { const k = norm(n); if (!k) continue; const hit = canon.find(c => same(c.k, k)); if (!hit) canon.push({ k, name: n }); }
  canon.forEach((c, i) => (c.color = PALETTE[i % PALETTE.length]));
  const find = n => { const k = norm(n); if (!k) return null; return canon.find(c => c.k === k) || canon.find(c => same(c.k, k)) || null; };
  return { list: canon, find, color: n => (find(n) || { color: '#8C87B8' }).color };
}

function timetable(items) {
  return items.filter(i => i.type === 'timetable').map(i => ({ ...i, name: courseName(i), dk: dayKey(i.day), s: toMin(i.start), e: toMin(i.end) }))
    .filter(i => i.dk).sort((a, b) => DAYS.indexOf(a.dk) - DAYS.indexOf(b.dk) || (a.s ?? 0) - (b.s ?? 0));
}
function nextClass(tt, now = Date.now()) {
  const n = kstNow(now); const di = DAYS.indexOf(n.day);
  for (let off = 0; off < 7; off++) {
    const dk = DAYS[(di + off) % 7];
    for (const c of tt.filter(c => c.dk === dk)) {
      if (off === 0 && c.e != null && c.e <= n.mins) continue;
      const live = off === 0 && c.s != null && c.s <= n.mins;
      const inMin = off * 1440 + (c.s ?? 0) - n.mins;
      return { ...c, live, inMin, off };
    }
  }
  return null;
}

// Score parsing -> percentage (0-100) or letter grade points.
function score(v) {
  const s = String(v == null ? '' : v).trim(); if (!s) return null;
  const L = s.toUpperCase().replace(/\s/g, ''); if (L in LETTER) return { letter: L, gp: LETTER[L], pct: LETTER_PCT[LETTER[L]] };
  if (/^P(ASS)?$/i.test(s)) return { letter: 'P', pct: null };
  let m = /(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/.exec(s); if (m && +m[2] > 0) return { pct: Math.max(0, Math.min(100, +m[1] / +m[2] * 100)), raw: s };
  m = /(-?\d+(?:\.\d+)?)\s*%/.exec(s); if (m) return { pct: Math.max(0, Math.min(100, +m[1])), raw: s };
  m = /^(-?\d+(?:\.\d+)?)$/.exec(s); if (m && +m[1] <= 100) return { pct: +m[1], raw: s };
  return null;
}
const attCounts = st => { const m = /present\s*(\d+)\D+late\s*(\d+)\D+early\s*(\d+)\D+absent\s*(\d+)/i.exec(String(st || '')); if (!m) return null; const [p, l, e, a] = m.slice(1).map(Number); return { present: p, late: l, early: e, absent: a, total: p + l + e + a }; };
const attVal = st => { const s = String(st || '').toLowerCase(); if (/결석|absent|결/.test(s) && !/출석/.test(s)) return 0; if (/지각|late|조퇴|early/.test(s)) return 0.5; if (/출석|present|attend|ok|인정|excused/.test(s)) return 1; return null; };
const submitted = it => /submit|제출|완료|done|graded|채점|turned/i.test(String(it.status || '')) && !/미제출|not|un/i.test(String(it.status || ''));


function creditCategory(raw) {
  const s = String(raw || '').replace(/\s+/g, '');
  if (!s) return '';
  if (/공학기초|약학기초|EngineeringBasic|PharmacyBasic/i.test(s)) return 'genedElective';
  if (/기초교양|기본공통교양|교양필수|BasicGeneral/i.test(s)) return 'genedBasic';
  if (/선택교양|역량교양|일반교양|ElectiveGeneral|핵심역량/i.test(s)) return 'genedElective';
  if (/^교양$|교양과정|GeneralEducation/i.test(s)) return 'gened';
  if (/학부\(전공\)기초|학부기초|전공기초|BasicUnder|UndergraduateBasic/i.test(s)) return 'majorFound';
  if (/자유선택|FreeElective/i.test(s)) return 'elective';
  if (/전공필수|전공학점|^전공$|전공과목|Major|융합전|복부전|\b부전/i.test(s) || (/전공/.test(s) && !/기초/.test(s))) return 'major';
  if (/교직|Teaching|기타|Other/i.test(s)) return 'other';
  return 'other';
}
function catBucket(cat) {
  if (cat === 'genedBasic' || cat === 'genedElective' || cat === 'gened') return 'gened';
  return cat || '';
}
function countsAsEarned(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return false;
  const head = s.split('·')[0].trim();
  if (/^(F|NP|WF|W|Fail|낙제)$/i.test(head.replace(/\s/g, ''))) return false;
  const sc = score(s);
  if (sc && sc.letter === 'F') return false;
  if (sc && sc.letter === 'P') return true;
  if (sc && sc.gp != null) return sc.gp > 0;
  if (/^[A-D][+-]?0?$/i.test(head.replace(/\s/g, ''))) return true;
  if (/^(P(ASS)?|S|이수|급제)$/i.test(head.replace(/\s/g, ''))) return true;
  return false;
}

const KS_TRACKS = [
  { id: 'general', total: 130, categories: { gened: 28, majorFound: 18, major: 54, elective: 30 } },
  { id: 'nursing', total: 140, categories: null },
  { id: 'architecture', total: 160, categories: null },
  { id: 'pharmacyTransfer', total: 160, categories: null },
  { id: 'pharmacy6', total: 240, categories: null }
];
function graduationRules(uniId) {
  const id = String(uniId || '');
  if (id === 'ks') return { uni: 'ks', defaultTrack: 'general', tracks: KS_TRACKS, total: 130 };
  return { uni: id, defaultTrack: '', tracks: [], total: null };
}
function graduationPlan({ earned, required, planned, pace }) {
  const e = Math.max(0, Number(earned) || 0);
  const req = Math.max(0, Number(required) || 0);
  const plan = Math.max(0, Number(planned) || 0);
  const p = Math.max(0, Number(pace) || 0);
  const remaining = Math.max(0, req - e);
  const afterThis = Math.max(0, remaining - plan);
  let moreSemesters = null;
  if (!req) moreSemesters = null;
  else if (remaining === 0 || plan >= remaining) moreSemesters = 0;
  else if (p > 0) moreSemesters = Math.ceil(afterThis / p);
  return { earned: e, required: req, planned: plan, pace: p, remaining, afterThis, moreSemesters, pct: req ? Math.min(100, e / req * 100) : 0 };
}

function performance(items, now = Date.now()) {
  const C = courses(items); const map = new Map();
  // Current term = latest YYYY-N seen on timetable/attendance; older portal grades are transcript, "GPA YYYY-N" rows are term GPAs.
  const TERM = /^(\d{4})-(\d)$/; const terms = items.filter(i => ['attendance', 'timetable'].includes(i.type) && TERM.test(i.date || '')).map(i => i.date).sort();
  const term = terms.at(-1) || null; const gpaHist = [], transcript = [];
  const get = n => { const c = C.find(n); if (!c) return null; if (!map.has(c.k)) map.set(c.k, { key: c.k, name: c.name, color: c.color, grades: [], att: [], asg: [], total: null, credits: null, attPct: null }); return map.get(c.k); };
  for (const it of items) {
    if (it.type === 'grade' && it.tab === 'portal' && (it.label === 'term' || /^GPA\s*\d{4}-\d$/i.test(it.title || ''))) { const g = parseFloat(it.score); if (!isNaN(g)) gpaHist.push({ term: it.date || String(it.title).replace(/^GPA\s*/i, ''), gpa: g, credits: +it.credits || 0 }); continue; }
    if (it.type === 'grade' && it.tab === 'portal' && TERM.test(it.date || '') && term && it.date < term) { transcript.push({ term: it.date, title: it.title, score: it.score, credits: +it.credits || 0, sc: score(it.score), category: it.category || '' }); continue; }
    const n = courseName(it); const r = get(n); if (!r) continue;
    if (it.type === 'timetable') { r.tt = 1; if (it.credits) r.credits = +it.credits || r.credits; if (it.professor) r.professor = it.professor; }
    else if (it.type === 'grade') {
      const sc = score(it.score);
      const courseLevel = it.tab === 'portal' && (!it.course || norm(it.title) === norm(it.course) || /total|final grade|총점|성적/i.test(it.title));
      if (courseLevel && sc) { r.total = { ...sc, label: it.score }; if (it.credits) r.credits = +it.credits || r.credits; if (it.category) r.category = it.category; }
      else r.grades.push({ title: it.title, score: it.score, sc, ts: it.ts, date: it.date || it.due });
    } else if (it.type === 'attendance') {
      if (it.credits && !r.credits) r.credits = +it.credits || null; if (it.professor && !r.professor && !it.ko) r.professor = it.professor;
      const cnt = attCounts(it.status);
      if (cnt) { r.attCnt = cnt; r.attPct = cnt.total ? cnt.present / cnt.total * 100 : null; r.att.push({ title: it.title, status: it.status, v: null, date: it.date }); continue; }
      const sc = score(it.score) || (/%|\//.test(it.status || '') ? score(it.status) : null);
      if (sc && sc.pct != null && (it.tab === 'portal' || /total|rate|출석률/i.test(it.title))) r.attPct = sc.pct;
      r.att.push({ title: it.title, status: it.status || it.score || '', v: attVal(it.status), date: it.date });
    } else if (it.type === 'assignment') {
      const d = parseDate(it.due); const sub = submitted(it);
      r.asg.push({ title: it.title, due: it.due, status: it.status || '', sub, missing: !sub && d && d < now, open: !sub && d && d >= now });
    }
  }
  const rows = [...map.values()].filter(r => r.grades.length || r.att.length || r.asg.length || r.total || r.credits || r.tt).map(r => {
    const vals = r.att.map(a => a.v).filter(v => v != null);
    if (r.attPct == null && vals.length) r.attPct = vals.reduce((a, b) => a + b, 0) / vals.length * 100;
    const pcts = r.grades.filter(g => g.sc && g.sc.pct != null);
    r.itemAvg = pcts.length ? pcts.reduce((a, g) => a + g.sc.pct, 0) / pcts.length : null;
    r.pct = r.total && r.total.pct != null ? r.total.pct : r.itemAvg;
    r.trend = pcts.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).map(g => g.sc.pct);
    r.done = r.asg.filter(a => a.sub).length; r.missing = r.asg.filter(a => a.missing);
    r.risk = [];
    if (r.attPct != null && r.attPct < 80) r.risk.push('Attendance ' + Math.round(r.attPct) + '%');
    if (r.missing.length) r.risk.push(r.missing.length + ' missing');
    if (r.pct != null && r.pct < 70) r.risk.push('Low score');
    if (r.trend.length >= 2 && r.trend.at(-1) < r.trend.at(-2) - 10) r.risk.push('Dropping');
    return r;
  });
  const gpaRows = rows.filter(r => r.total && r.total.gp != null);
  const cr = gpaRows.reduce((a, r) => a + (r.credits || 3), 0);
  gpaHist.sort((a, b) => a.term < b.term ? -1 : 1);
  const hc = gpaHist.reduce((a, g) => a + (g.credits || 0), 0);
  const cum = gpaHist.length ? (hc ? gpaHist.reduce((a, g) => a + g.gpa * g.credits, 0) / hc : gpaHist.reduce((a, g) => a + g.gpa, 0) / gpaHist.length) : null;
  const gpa = gpaRows.length ? gpaRows.reduce((a, r) => a + r.total.gp * (r.credits || 3), 0) / cr : cum;
  const scored = rows.filter(r => r.pct != null);
  const avg = scored.length ? scored.reduce((a, r) => a + r.pct, 0) / scored.length : null;
  const att = rows.filter(r => r.attPct != null); const cnts = rows.filter(r => r.attCnt); const cT = cnts.reduce((a, r) => a + r.attCnt.total, 0);
  const attAvg = cT ? cnts.reduce((a, r) => a + r.attCnt.present, 0) / cT * 100 : att.length ? att.reduce((a, r) => a + r.attPct, 0) / att.length : null;
  const sorted = scored.slice().sort((a, b) => b.pct - a.pct);
  const asgAll = rows.flatMap(r => r.asg);
  const earnedByCat = {};
  const seenE = new Set();
  let courseSum = 0;
  const addEarned = (title, credits, scoreStr, category, termKey) => {
    const cr = +credits || 0;
    if (!cr || !countsAsEarned(scoreStr)) return;
    const id = (termKey || '') + '|' + (title || '');
    if (seenE.has(id)) return;
    seenE.add(id);
    courseSum += cr;
    if (category) {
      const b = catBucket(creditCategory(category)) || 'other';
      earnedByCat[b] = (earnedByCat[b] || 0) + cr;
    }
  };
  transcript.forEach(c => addEarned(c.title, c.credits, c.score, c.category, c.term));
  rows.forEach(r => { if (r.total && r.total.label) addEarned(r.name, r.credits, r.total.label, r.category, term || 'current'); });
  const earned = hc > 0 ? hc : courseSum;
  return { rows, gpa, avg, attAvg, best: sorted[0] || null, weakest: sorted.length > 1 ? sorted.at(-1) : null, atRisk: rows.filter(r => r.risk.length), done: asgAll.filter(a => a.sub).length, totalAsg: asgAll.length, term, gpaHist, cumGpa: cum, transcript, earned, earnedByCat: Object.keys(earnedByCat).length ? earnedByCat : null, courseCredits: courseSum };
}

function left(due, now = Date.now()) { const d = parseDate(due); if (!d) return null; const ms = d - now; const a = Math.abs(ms); const days = Math.floor(a / 864e5), hrs = Math.floor(a % 864e5 / 36e5), mins = Math.floor(a % 36e5 / 6e4); return { ms, d, txt: ms < 0 ? 'Overdue' : days ? `${days}d ${hrs}h` : hrs ? `${hrs}h ${mins}m` : `${mins}m`, level: ms < 0 ? 'over' : ms < 864e5 ? 'hot' : ms < 3 * 864e5 ? 'warm' : 'cool' }; }
function deadlines(items, now = Date.now()) { return items.filter(i => i.type === 'assignment' && i.due && !submitted(i)).map(i => ({ ...i, l: left(i.due, now) })).filter(i => i.l).sort((a, b) => a.l.d - b.l.d); }


const KR_SURNAMES = new Set(['kim','lee','park','choi','jung','jeong','kang','cho','jo','yoon','yun','jang','lim','im','han','oh','seo','shin','kwon','hwang','ahn','an','song','hong','yu','yoo','ko','go','moon','mun','son','yang','bae','baek','nam','ha','kwak','jeon','chun','ryu','no','noh','huh','heo']);
const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
const isHangul = s => /[\uac00-\ud7a3]/.test(s || '');
const isLatin = s => /[A-Za-z]/.test(s || '') && !isHangul(s);
const cleanNm = s => String(s || '').replace(/\s+/g, ' ').replace(/[<>]/g, '').trim();
function friendlyPersonName(nameEn, nameKo, fallback) {
  const en = cleanNm(nameEn), ko = cleanNm(nameKo);
  if (en && isLatin(en)) {
    const parts = en.split(' ').filter(Boolean);
    if (parts.length === 1) return titleCase(parts[0]);
    const low = parts.map(t => t.toLowerCase().replace(/[^a-z]/g, ''));
    const firstIsKr = KR_SURNAMES.has(low[0]), lastIsKr = KR_SURNAMES.has(low[low.length - 1]);
    if (firstIsKr && !lastIsKr) return titleCase(parts[1] || parts[0]);
    if (lastIsKr && !firstIsKr) return titleCase(parts[0]);
    if (parts.every(t => t === t.toUpperCase())) return titleCase(parts[parts.length - 1]);
    return titleCase(parts[0]);
  }
  if (ko && isHangul(ko)) return ko;
  return cleanNm(fallback) || '';
}
function displayName(me, fallback, lang) {
  fallback = fallback || 'Student';
  if (!me) return fallback;
  // In an English/Uzbek/Russian UI a friendly Latin name reads better than Hangul only;
  // with no Latin name on file the Korean name is kept.
  const latin = friendlyPersonName(me.name_en || me.nameEn, '', '');
  if (latin && /^(en|uz|ru)$/i.test(lang || '')) return latin;
  const portal = cleanNm(me.name) || friendlyPersonName(me.name_en || me.nameEn, me.name_ko || me.nameKo, '');
  if (portal) return portal;
  return fallback;
}
function formatRoom(raw) {
  const s = cleanNm(raw); if (!s) return '';
  let m = /^(?:bldg\.?|bld\.?|building)\s*([0-9A-Za-z]+)\s*[#]?\s*(\d+[A-Za-z]?)$/i.exec(s.replace(/\s+/g, ' ').replace(/\s*#\s*/, ' #'));
  if (!m) { const loose = /(?:bldg\.?|bld\.?|building)\s*([0-9A-Za-z]+).*?[ #]?\s*(\d+[A-Za-z]?)\s*$/i.exec(s); if (loose) m = loose; }
  if (m) return 'Bldg ' + m[1] + ' · Room ' + m[2];
  const kor = /^(.+?관)\s*(\S+호)$/.exec(s); if (kor) return kor[1] + ' · ' + kor[2];
  const hyphen = /^(\d{1,3})-(\d{2,4}[A-Za-z]?)$/.exec(s); if (hyphen) return 'Bldg ' + hyphen[1] + ' · Room ' + hyphen[2];
  if (/^room\s+/i.test(s)) return s.replace(/^room\s+/i, 'Room ');
  return s;
}
function roomLine(raw) { return formatRoom(raw) || 'Room TBA'; }

// Shown length of the code-request ring, 0–96. A full turn paints as an empty
// ring, so a fresh request keeps a visible gap of track.
function requestRingShown(ms, total) {
  const t = Number(total) > 0 ? Number(total) : 1;
  const left = Number(ms);
  if (!Number.isFinite(left) || left <= 0) return 0;
  const frac = Math.min(1, left / t);
  const shown = Math.min(96, Math.max(4, frac * 100));
  return Math.round(shown * 10) / 10;
}

// What's New auto-advance. Reduced motion and an active touch never move the card.
function whatsNewStep(state, action) {
  const count = Math.max(1, state.count | 0);
  let index = Number.isFinite(+state.index) ? ((+state.index % count) + count) % count : 0;
  let interacting = !!state.interacting;
  const reduce = !!state.reduce;
  const kind = action && typeof action === 'object' ? action.type : action;
  if (kind === 'down') interacting = true;
  else if (kind === 'up' || kind === 'cancel') interacting = false;
  else if (kind === 'tick') { if (!reduce && !interacting) index = (index + 1) % count; }
  else if (kind === 'go' && action) { const i = action.index | 0; if (i >= 0 && i < count) index = i; }
  return { index, interacting, count, auto: !reduce && !interacting };
}

// ---- anonymous screen-view meter: buffers counts in memory, flushes one batched POST (no ids, no personal data) ----
// send(counts) must return a promise; on failure the counts are put back (bounded) so nothing is double-sent or lost silently.
function makeMeter(send, { flushMs = 60000, maxPending = 20, setT = g.setTimeout, clearT = g.clearTimeout } = {}) {
  let pending = {}, last = null, timer = 0, busy = false;
  const total = () => Object.values(pending).reduce((a, b) => a + b, 0);
  async function flush() {
    if (busy || !total()) return false;
    const batch = pending; pending = {}; busy = true; if (timer) { clearT(timer); timer = 0; }
    try { await send(batch); return true; }
    catch { for (const k in batch) pending[k] = Math.min(50, (pending[k] || 0) + batch[k]); return false; }
    finally { busy = false; }
  }
  function track(screen, { force = false } = {}) {
    if (!screen) return;
    if (!force && screen === last) return; // re-renders of the same screen are not new views
    last = screen; pending[screen] = (pending[screen] || 0) + 1;
    if (total() >= maxPending) flush(); else if (!timer) timer = setT(() => { timer = 0; flush(); }, flushMs);
  }
  return { track, flush, pending: () => ({ ...pending }), reset: () => { last = null; } };
}

// First-run picker model: one primary (ready) school; everything else stays behind "I'm at another school".
function pickerModel(unis, q = '') {
  const list = Array.isArray(unis) ? unis : [];
  const primary = list.find(u => u.ready) || null;
  const others = list.filter(u => !u.ready);
  const n = String(q || '').trim().toLowerCase();
  const found = !n ? others : others.filter(u => String(u.nameEn).toLowerCase().includes(n) || String(u.nameKo).includes(String(q).trim()) || String(u.id).toLowerCase().includes(n));
  return { primary, others, found };
}

// Sync progress: map the server's privateSync.status to a 3-step view (logging in -> courses -> e-class).
const SYNC_STEPS = ['login', 'courses', 'eclass'];
function syncProgress(status) {
  const at = { requested: 0, running: 1, eclass_loading: 2 }[status];
  if (at == null) return null; // not in progress
  return SYNC_STEPS.map((id, i) => ({ id, state: i < at ? 'done' : i === at ? 'active' : 'todo' }));
}

// Forward-only progress estimate for a running sync: the bar sits in the band of the current step, creeps with time inside it,
// and never goes below what it already showed (prev). stalled = past the 60s limit, so the UI offers Retry instead of spinning.
const SYNC_EST_S = 45, SYNC_LIMIT_S = 60;
function syncMeter(status, elapsedMs, prev = 0) {
  const at = { requested: 0, running: 1, eclass_loading: 2 }[status];
  if (at == null) return null;
  const el = Math.max(0, Number(elapsedMs) || 0) / 1000;
  const lo = [4, 34, 67][at], hi = [33, 66, 94][at];
  const pct = Math.round(Math.max(Number(prev) || 0, lo, Math.min(el / SYNC_EST_S * 94, hi)));
  return { pct, leftS: Math.max(5, Math.ceil((SYNC_EST_S - el) / 5) * 5), stalled: el >= SYNC_LIMIT_S };
}
const api = { makeMeter, pickerModel, syncProgress, syncMeter, SYNC_STEPS, SYNC_EST_S, SYNC_LIMIT_S, PALETTE, DAYS, parseDate, dayKey, kstNow, toMin, norm, courses, timetable, nextClass, score, attVal, attCounts, submitted, performance, left, deadlines, courseName, friendlyPersonName, displayName, formatRoom, roomLine, creditCategory, catBucket, countsAsEarned, graduationRules, graduationPlan, requestRingShown, whatsNewStep };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
g.KSL = api;
})(typeof window !== 'undefined' ? window : globalThis);
