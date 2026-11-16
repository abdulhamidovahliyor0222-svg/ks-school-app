// Kyungsung portal + e-class scraper (runs inside the Worker). No secrets are logged or returned.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

// ---------- cookie jar ----------
export class Jar {
  constructor(list, max = 40) { this.c = Array.isArray(list) ? list : []; this.n = 0; this.max = max; }
  set(host, sc) {
    const parts = sc.split(';').map(s => s.trim()); const [nv, ...attrs] = parts; const i = nv.indexOf('='); if (i < 1) return;
    const name = nv.slice(0, i), value = nv.slice(i + 1); let domain = host, path = '/', expired = false;
    for (const a of attrs) { const [k, v = ''] = a.split('='); const kl = k.toLowerCase();
      if (kl === 'domain' && v) domain = v.replace(/^\./, '').toLowerCase();
      else if (kl === 'path' && v) path = v;
      else if (kl === 'max-age' && Number(v) <= 0) expired = true;
      else if (kl === 'expires' && Date.parse(v) < Date.now()) expired = true; }
    this.c = this.c.filter(x => !(x.n === name && x.d === domain && x.p === path));
    if (!expired) this.c.push({ n: name, v: value, d: domain, p: path });
  }
  header(u) { const { hostname, pathname } = new URL(u); return this.c.filter(x => (hostname === x.d || hostname.endsWith('.' + x.d)) && pathname.startsWith(x.p)).map(x => x.n + '=' + x.v).join('; '); }
  get(name, host) { const x = this.c.find(c => c.n === name && (!host || host === c.d || host.endsWith('.' + c.d))); return x ? x.v : null; }
  drop(name) { this.c = this.c.filter(x => x.n !== name); }
  toJSON() { return this.c; }
}

function charsetOf(ct, buf) {
  const m = /charset=([\w-]+)/i.exec(ct || ''); if (m) return m[1].toLowerCase();
  const head = new TextDecoder('latin1').decode(buf.slice(0, 2048)); const n = /charset=["']?([\w-]+)/i.exec(head); return n ? n[1].toLowerCase() : 'utf-8';
}
export function decodeBody(buf, ct) {
  let cs = charsetOf(ct, buf); if (cs === 'ks_c_5601-1987' || cs === 'euckr') cs = 'euc-kr';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder('utf-8').decode(buf); }
}

// one request, no auto-redirect, cookies tracked
export async function req(jar, url, { method = 'GET', body, referer, headers = {}, timeout = 15000 } = {}) {
  const h = { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8', ...headers };
  const ck = jar.header(url); if (ck) h.cookie = ck; if (referer) h.referer = referer;
  if (body && typeof body === 'string' && !h['content-type']) h['content-type'] = 'application/x-www-form-urlencoded';
  if (jar && ++jar.n > jar.max) throw Object.assign(new Error('subrequest budget reached (' + jar.max + ')'), { budget: true });
  const r = await fetch(url, { method, body, headers: h, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
  const host = new URL(url).hostname;
  const sc = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : (r.headers.get('set-cookie') ? [r.headers.get('set-cookie')] : []);
  for (const s of sc) jar.set(host, s);
  const buf = await r.arrayBuffer();
  const loc = r.headers.get('location');
  return { status: r.status, url, location: loc ? new URL(loc, url).href : null, text: decodeBody(new Uint8Array(buf), r.headers.get('content-type')), ct: r.headers.get('content-type') || '' };
}

// ---------- HTML helpers ----------
const ent = t => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
export const txt = h => ent(String(h).replace(/<br\s*\/?>/gi, ' / ').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/^( \/ )+|( \/ )+$/g, '').trim();
export function tables(html) {
  const out = []; const tre = /<table[\s\S]*?<\/table>/gi; let t;
  // innermost tables first: strip nested by only taking tables without inner <table
  const src = String(html); let m; const re = /<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/gi;
  while ((m = re.exec(src))) {
    const rows = []; let r; const rre = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    while ((r = rre.exec(m[1]))) { const cells = []; let c; const cre = /<t([hd])\b([^>]*)>([\s\S]*?)<\/t[hd]>/gi;
      while ((c = cre.exec(r[1]))) { const span = /colspan=["']?(\d+)/i.exec(c[2]); const rs = /rowspan=["']?(\d+)/i.exec(c[2]); cells.push({ t: txt(c[3]), h: c[1].toLowerCase() === 'h', cs: span ? +span[1] : 1, rs: rs ? +rs[1] : 1 }); }
      if (cells.length) rows.push(cells); }
    if (rows.length) out.push(rows);
  }
  void tre; void t; return out;
}
const has = (s, ...k) => k.some(x => s.includes(x));
function headerIdx(rows) { for (let i = 0; i < Math.min(rows.length, 4); i++) { const j = rows[i].map(c => c.t.replace(/\s/g, '')).join('|'); if (rows[i].length >= 2 && (rows[i].some(c => c.h) || has(j, '과목', '교과목', 'Course', 'Year', 'TIME'))) return i; } return -1; }
function colMap(head, spec) { const m = {}; head.forEach((c, i) => { for (const [k, keys] of Object.entries(spec)) if (m[k] == null && keys.some(x => c.replace(/\s/g, '').includes(x))) m[k] = i; }); return m; }

// ---------- parsers ----------
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const EN = { MON: '월', TUE: '화', WED: '수', THU: '목', FRI: '금', SAT: '토', SUN: '일' };
const DAY_EN = { 월: 'Mon', 화: 'Tue', 수: 'Wed', 목: 'Thu', 금: 'Fri', 토: 'Sat', 일: 'Sun' };
function cellInfo(t) {
  t = t.replace(/\s*\/\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(.*?)\s*\(([A-Z]{1,3}\d{3,}[A-Z0-9]*)\)\s*(.*)$/.exec(t); if (!m) { const parts = t.split(' / '); return { title: parts[0], room: parts.slice(1).join(' '), professor: '', kind: '', code: '' }; }
  let rest = m[3]; const room = (/(Bldg\.?\s*\S+\s*#\s*\S+|\S+관\s*\S+호|\d+-\d+)\s*$/.exec(rest) || [])[1] || ''; if (room) rest = rest.slice(0, rest.length - room.length).trim();
  const kind = (/^(이론\+실습|이론|실습|실기|[^\sA-Za-z]+)\s+/.exec(rest) || [])[1] || ''; const professor = rest.slice(kind.length).trim();
  return { title: m[1].trim(), code: m[2], kind: { '이론': 'Lecture', '실습': 'Practice', '이론+실습': 'Lecture + practice', '실기': 'Studio' }[kind] || kind, professor, room };
}
export function parseTimetable(html) {
  const out = [];
  for (const rows of tables(html)) {
    const hi = headerIdx(rows); if (hi < 0) continue; const head = rows[hi].map(c => c.t);
    const dayCols = head.map((h, i) => { const k = h.replace(/\s|요일/g, ''); return [EN[k.toUpperCase().slice(0, 3)] || DAYS.find(d => k === d), i]; }).filter(x => x[0]);
    if (dayCols.length >= 4) { // grid timetable (rowspan aware)
      const occ = {}; const slots = {};
      for (let r = hi + 1; r < rows.length; r++) { let col = 0; const per = rows[r][0] ? rows[r][0].t : String(r);
        for (const cell of rows[r]) { while (occ[r + ':' + col]) col++;
          for (let k = 1; k < cell.rs; k++) occ[(r + k) + ':' + col] = 1;
          const d = dayCols.find(x => x[1] === col); if (d && cell.t) { const key = d[0] + '|' + cell.t; (slots[key] = slots[key] || { day: d[0], t: cell.t, p: [] }).p.push(per); for (let k = 1; k < cell.rs; k++) slots[key].p.push(rows[r + k] && rows[r + k][0] ? rows[r + k][0].t : ''); }
          col += cell.cs; } }
      for (const s of Object.values(slots)) { const c = cellInfo(s.t); const t0 = /(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/.exec(s.p[0]) || []; const t1 = /(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/.exec(s.p[s.p.length - 1]) || [];
        out.push({ source: 'portal', type: 'timetable', title: c.title, course: c.title, day: DAY_EN[s.day], start: t0[1] || s.p[0], end: t1[2] || s.p[s.p.length - 1], room: c.room, professor: c.professor, desc: c.kind, label: c.code, id: `tt|${s.day}|${c.code || c.title}` }); }
      if (out.length) return out; continue;
    }
    const m = colMap(head, { title: ['교과목명', '과목명', '강좌명'], professor: ['교수', '담당'], credits: ['학점'], time: ['강의시간', '시간', '요일'], room: ['강의실'], code: ['과목코드', '학수번호', '분반'] });
    if (m.title == null || (m.time == null && m.room == null)) continue;
    for (const r of rows.slice(hi + 1)) { const g = k => (m[k] != null && r[m[k]] ? r[m[k]].t : ''); const title = g('title'); if (!title || title === head[m.title]) continue;
      out.push({ source: 'portal', type: 'timetable', title, course: title, professor: g('professor'), credits: g('credits'), desc: g('time'), room: g('room'), id: 'tt|' + (g('code') || title) }); }
    if (out.length) return out;
  }
  return out;
}
export function parseGrades(html) {
  const out = [];
  for (const rows of tables(html)) {
    const hi = headerIdx(rows); if (hi < 0) continue; const head = rows[hi].map(c => c.t);
    const m = colMap(head, { title: ['교과목명', '과목명', '강좌명', 'CourseName'], grade: ['등급', '성적', '평가', 'Grade'], point: ['평점'], credits: ['학점', 'Credit'], year: ['Year', '년도', '학년도'], smt: ['Semester', '학기'], code: ['과목코드', '학수번호', 'CourseCode'], category: ['이수구분', '과목구분', 'Classification', 'CourseType'] });
    if (m.year != null && m.title == null && head.some(h => /GPA|평점평균/.test(h))) { const gi = head.findIndex(h => /GPA|평점평균/.test(h)); const ci = head.findIndex(h => /Confirmed|취득/.test(h));
      for (const r of rows.slice(hi + 1)) if (r[m.year] && /^\d{4}$/.test(r[m.year].t)) out.push({ source: 'portal', type: 'grade', title: `GPA ${r[m.year].t}-${r[m.smt] ? r[m.smt].t : ''}`, label: 'term', score: r[gi] ? r[gi].t : '', credits: ci >= 0 && r[ci] ? r[ci].t : '', date: r[m.year].t + '-' + (r[m.smt] ? r[m.smt].t : ''), id: `gpa|${r[m.year].t}|${r[m.smt] ? r[m.smt].t : ''}` });
      continue; }
    if (m.title == null || (m.grade == null && m.point == null)) continue;
    for (const r of rows.slice(hi + 1)) { const g = k => (m[k] != null && r[m[k]] ? r[m[k]].t : ''); const title = g('title'); if (!title) continue;
      const score = [g('grade'), g('point')].filter(Boolean).join(' · ');
      const term = [g('year'), g('smt')].filter(Boolean).join('-'); if (!score) continue;
      out.push({ source: 'portal', type: 'grade', title, course: title, score, credits: g('credits'), date: term, label: g('code'), category: g('category'), id: 'gr|' + term + '|' + (g('code') || title) }); }
  }
  return out;
}
export function parseAttendance(html) {
  const out = [];
  for (const rows of tables(html)) for (const r of rows) { const c = r.map(x => x.t);
    if (c.length >= 11 && /^\d{4}$/.test(c[0]) && /^\d$/.test(c[1]) && /^\d+$/.test(c[7]))
      out.push({ source: 'portal', type: 'attendance', title: c[3], course: c[3], professor: c[6], credits: c[4], label: c[2], status: `present ${c[7]} · late ${c[8]} · left early ${c[9]} · absent ${c[10]}`, score: c[10], date: c[0] + '-' + c[1], id: 'at|' + c[0] + c[1] + '|' + c[2] }); }
  if (out.length) return out;
  for (const rows of tables(html)) {
    const hi = headerIdx(rows); if (hi < 0) continue; const head = rows[hi].map(c => c.t);
    const m = colMap(head, { title: ['교과목명', '과목명', '강좌명'], present: ['출석'], absent: ['결석'], late: ['지각'], early: ['조퇴'], rate: ['출석률', '%'] });
    if (m.title == null || (m.absent == null && m.present == null)) continue;
    for (const r of rows.slice(hi + 1)) { const g = k => (m[k] != null && r[m[k]] ? r[m[k]].t : ''); const title = g('title'); if (!title) continue;
      const status = [g('present') && 'present ' + g('present'), g('absent') && 'absent ' + g('absent'), g('late') && 'late ' + g('late'), g('early') && 'left early ' + g('early')].filter(Boolean).join(' · ');
      out.push({ source: 'portal', type: 'attendance', title, course: title, status, score: g('rate'), id: 'at|' + title }); }
    if (out.length) break;
  }
  return out;
}
export function parseSportalBoard(html) {
  const out = []; const seen = new Set(); const are = /<a[^>]+href=["']([^"']*mode=view[^"']*board_seq=(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>([\s\S]{0,400})/gi; let a;
  while ((a = are.exec(html))) { const title = txt(a[3]); if (!title || seen.has(a[2])) continue; seen.add(a[2]); const d = /(\d{4}[.-]\d{2}[.-]\d{2})/.exec(a[4]);
    out.push({ source: 'portal', type: 'notice', title: title.replace(/^(공지|새글|NEW)\s+/, ''), date: d ? d[1] : '', url: new URL(ent(a[1]), 'https://kscms.ks.ac.kr/kor/CMS/Board/Board.do').href, id: 'sp|' + a[2] }); }
  if (out.length) return out; const re = /href=['"]\?mCode=([\w-]+)&(?:amp;)?mode=view&(?:amp;)?mgr_seq=(\d+)&(?:amp;)?board_seq=(\d+)[^'"]*['"][^>]*>([\s\S]*?)<\/a>[\s\S]*?<td class="date">([^<]*)<\/td>/g; let m;
  while ((m = re.exec(html))) out.push({ source: 'portal', type: 'notice', title: txt(m[4]), date: m[5].trim(), url: `https://kscms.ks.ac.kr/sportal/CMS/Board/Board.do?mCode=${m[1]}&mode=view&mgr_seq=${m[2]}&board_seq=${m[3]}`, id: 'sp|' + m[3] });
  return out;
}

// ---------- page snapshots for parser tuning (headers only) ----------
export function shape(html) { return { len: html.length, title: (/<title>([^<]*)/i.exec(html) || [])[1] || '', tables: tables(html).slice(0, 6).map(rows => rows.slice(0, 2).map(r => r.map(c => c.t.slice(0, 20)))) }; }

// Student name from a portal / sugang / menu page. English name wins over Korean.
const looksLikeId = s => /^[A-Za-z]?\d{5,}$/.test(s) || /^\d{8,}$/.test(s);
const NOT_A_NAME_KO = /^(학생|교수|전공|학부|학과|학번|학적|학년|이름|성명|과목|출석|성적)$/;
const looksLikeNameKo = s => {
  const t = String(s || '').trim();
  if (!t || looksLikeId(t) || /\d/.test(t) || NOT_A_NAME_KO.test(t)) return false;
  const parts = t.split(/\s+/);
  if (parts.length < 1 || parts.length > 8) return false;
  if (!parts.every(p => /^[\uac00-\ud7a3]{1,8}$/.test(p))) return false;
  const n = parts.join('').length;
  return n >= 2 && n <= 24;
};
const looksLikeNameEn = s => /^[A-Za-z][A-Za-z .'\-]{1,60}$/.test(s) && /[A-Za-z]{2,}/.test(s) && !looksLikeId(s);
export function parsePortalProfile(html) {
  const h = String(html || '');
  let nameEn = '', nameKo = '';
  const take = (en, ko) => {
    en = txt(en || '').trim(); ko = txt(ko || '').trim();
    if (!nameEn && looksLikeNameEn(en)) nameEn = en;
    if (!nameKo && looksLikeNameKo(ko)) nameKo = ko;
  };
  const labelRe = /<t[hd][^>]*>\s*(영문\s*성명|영문명|영문이름|English\s*Name|Name\s*\(Eng(?:lish)?\)|한글\s*성명|한글명|성명|이름|Student\s*Name|Name)\s*<\/t[hd]>\s*<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi;
  let m;
  while ((m = labelRe.exec(h))) {
    const lab = txt(m[1]).replace(/\s+/g, '');
    const val = txt(m[2]);
    if (/영문|English|Eng/i.test(lab)) take(val, '');
    else take('', val);
  }
  const text = txt(h);
  const pair = (re, into) => { const x = re.exec(text); if (x) into(x[1]); };
  pair(/영문(?:성명|명|이름)\s*[:：]\s*([A-Za-z][A-Za-z .'\-]{1,60})/, v => take(v, ''));
  pair(/(?:English\s*Name|Name\s*\(Eng(?:lish)?\))\s*[:：]\s*([A-Za-z][A-Za-z .'\-]{1,60})/i, v => take(v, ''));
  pair(/(?:한글(?:성명|명)|성명|이름)\s*[:：]\s*([\uac00-\ud7a3]{2,12})/, v => take('', v));
  const js = (re, into) => { const x = re.exec(h); if (x) into(x[1]); };
  js(/\b(?:eng(?:lish)?Nm|engName|userEngNm|ename|eng_nm)\s*=\s*['"]([^'"]+)['"]/i, v => take(v, ''));
  js(/\b(?:userNm|userName|stuNm|stdNm|kname|korNm|korName|kor_nm|user_nm)\s*=\s*['"]([^'"]+)['"]/i, v => {
    if (looksLikeNameEn(v)) take(v, ''); else take('', v);
  });
  if (!nameKo) {
    const g = /([가-힣]{2,6})\s*님/.exec(text);
    if (g && !/학생|교수|관리|사용자/.test(g[1])) take('', g[1]);
  }
  return { nameEn: nameEn || '', nameKo: nameKo || '' };
}
export function mergeProfile(a = {}, b = {}) {
  return { nameEn: a.nameEn || b.nameEn || '', nameKo: a.nameKo || b.nameKo || '' };
}


// ---------- portal login chain ----------
export class LoginFailed extends Error {}
const PORTAL = 'https://portal.ks.ac.kr';
const APPS = 'https://apps.ks.ac.kr/ksu';
const MENU = APPS + '/servlet/webLib.KsuMenuServlet';
export const PAGES = {
  timetable: 'https://sugang.ks.ac.kr/sug/sug.Sug0026q.do?cmd=portal&tname=00058',
  grades: 'https://sugang.ks.ac.kr/sug/sug.Sug0051q.do?cmd=portal&tname=00061',
  attendance: APPS + '/servlet/ksup8.Manager2?cmd=person_chulgyeol&tname=00200',
  notices: 'https://kscms.ks.ac.kr/kor/CMS/Board/Board.do?mCode=MN146',
};
// second request each page's own JS makes (onLoad / button) to load the rows
const POSTS = {
  timetable: ['https://sugang.ks.ac.kr/sug/sug.Sug0026q.do', 'strCommand=SIGANLIST&strSmtGbn=1&strGubun=ALL'],
  grades: ['https://sugang.ks.ac.kr/sug/sug.Sug0051q.do', 'strCommand=DISPLAY01&strGubun=ALL&strGbn=1'],
};

// Only a status-based answer may become LoginFailed, because that costs the student a strike. A 5xx, throttling, an
// unexpected redirect or any other non-200 status means the portal is unavailable: a plain Error, never a strike. The
// page text is never inspected — a wrong-password page can itself contain words like "일시적" or "blocked".
export function loginOutcome(r) {
  const status = +r.status || 0, loc = String(r.location || '');
  const down = () => new Error('portal login unavailable (HTTP ' + status + ')');
  if (status >= 300 && status < 400) return /login\.do/i.test(loc) ? new LoginFailed('portal rejected the login (status ' + status + ')') : down();
  if (status !== 200) return down();
  return new LoginFailed('portal rejected the login (status ' + status + ')');
}

export async function portalLogin(jar, id, pw, log = () => {}) {
  await req(jar, PORTAL + '/login.do'); log('login.do');
  const r = await req(jar, PORTAL + '/user/login.do', { method: 'POST', referer: PORTAL + '/login.do', body: new URLSearchParams({ userId: id, userPass: pw }).toString() });
  if (!(r.status >= 300 && r.status < 400 && r.location && r.location.includes('bandi.ks.ac.kr'))) throw loginOutcome(r);
  log('user/login.do -> bandi');
  const b = await req(jar, r.location, { referer: PORTAL + '/login.do' }); log('bandi ' + b.status + ' -> ' + (b.location || '').split('?')[0]);
  const ap = await req(jar, PORTAL + '/sso/agentProc.jsp', { referer: 'https://bandi.ks.ac.kr/' });
  const km = /sKey\s*=\s*encodeURIComponent\('([^']+)'\)/.exec(ap.text); if (!km) throw new Error('agentProc: no sKey (status ' + ap.status + ')');
  log('agentProc ok');
  const KS = encodeURIComponent(encodeURIComponent(km[1])); // page does encodeURIComponent, jQuery encodes again
  const ref = PORTAL + '/sso/agentProc.jsp';
  // same order as the portal page: KSU, sugang, kscms
  const a = await req(jar, APPS + '/servlet/webLib.SSOwebagent_v2?KSINFO=' + KS + '&_=' + Date.now(), { referer: ref, headers: { accept: 'application/json, text/javascript, */*; q=0.01', 'x-requested-with': 'XMLHttpRequest' } }); log('ksu sso ' + a.status);
  const s = await req(jar, 'https://sugang.ks.ac.kr/sug/sso_processing_from_portal.jsp?KSINFO=' + KS + '&_=' + Date.now(), { referer: ref, headers: { accept: 'application/json, text/javascript, */*; q=0.01' } }); log('sugang sso ' + s.status);
  const c = await req(jar, 'https://kscms.ks.ac.kr/common/sso/sso_processing_from_ksportal.jsp?KSINFO=' + KS, { referer: ref }); log('kscms sso ' + c.status);
  const menuOk = t => t.includes('Sug0026q') || t.includes('tname=');
  let menu = await req(jar, MENU, { referer: APPS + '/' }); log('menu ' + menu.status + ' ' + menu.text.length);
  if (!menuOk(menu.text)) { // password was accepted; re-run only the SSO hand-off once (no second password POST)
    await new Promise(r => setTimeout(r, 1500));
    const ap2 = await req(jar, PORTAL + '/sso/agentProc.jsp', { referer: 'https://bandi.ks.ac.kr/' }); const km2 = /sKey\s*=\s*encodeURIComponent\('([^']+)'\)/.exec(ap2.text);
    if (km2) { const K2 = encodeURIComponent(encodeURIComponent(km2[1]));
      await req(jar, APPS + '/servlet/webLib.SSOwebagent_v2?KSINFO=' + K2 + '&_=' + Date.now(), { referer: ref, headers: { accept: 'application/json, text/javascript, */*; q=0.01', 'x-requested-with': 'XMLHttpRequest' } });
      menu = await req(jar, MENU, { referer: APPS + '/' }); log('menu retry ' + menu.status + ' ' + menu.text.length); }
  }
  if (!menuOk(menu.text)) { const t = menu.text; const why = /중복|다른\s*곳|duplicate/i.test(t) ? 'duplicate' : /login\.do|logout_v2|로그인/.test(t) ? 'session' : menu.status >= 500 ? 'server' : 'unknown';
    const e = new Error('menu not available after SSO (' + why + ', ' + menu.status + ', ' + t.length + 'b)'); e.kind = 'portal_' + why; e.snippet = t.replace(/\s+/g, ' ').slice(0, 400); throw e; }
  return { menu: menu.text };
}

export async function follow(jar, url, referer, max = 6) {
  let r = await req(jar, url, { referer });
  for (let i = 0; i < max && r.status >= 300 && r.status < 400 && r.location; i++) { const prev = r.url; r = await req(jar, r.location, { referer: prev }); }
  return r;
}

// creds = { KS_PORTAL_ID, KS_PORTAL_PASSWORD } of ONE student. A fresh cookie jar per call: cookies are never shared between users.
export async function scrapePortal(creds, log = () => {}) {
  if (!creds || !creds.KS_PORTAL_ID || !creds.KS_PORTAL_PASSWORD) throw new Error('no portal credentials');
  const jar = new Jar();
  const trail = []; const lg = m => { trail.push(m); log(m); };
  let menu; try { ({ menu } = await portalLogin(jar, creds.KS_PORTAL_ID, creds.KS_PORTAL_PASSWORD, lg)); }
  catch (e) { e.trail = trail; if (!(e instanceof LoginFailed)) await portalLogout(jar); throw e; }
  return scrapePortalJar(jar, menu, lg);
}
// reads timetable / grades / attendance / notices with an already signed-in jar (same student only)
export async function scrapePortalJar(jar, menu, log = () => {}) {
  const items = []; const shapes = {}; const errors = [];
  let profile = parsePortalProfile(menu || '');
  const pages = Object.entries(PAGES).map(([k, u]) => [k, menu.includes(u.split('?')[0].split('/').pop()) || k === 'notices' ? u : u]);
  for (const [k, u] of pages) { // sequential, like a user clicking menu links
    try { let r = await follow(jar, u, k === 'notices' ? 'https://kscms.ks.ac.kr/sportal/Main.do' : MENU);
      if (POSTS[k] && r.status === 200) r = await req(jar, POSTS[k][0], { method: 'POST', body: POSTS[k][1], referer: u });
      shapes[k] = { status: r.status, url: r.url, ...shape(r.text), raw: r.text.slice(0, 60000) };
      if (r.status >= 400) throw new Error('HTTP ' + r.status);
      if (/logout_v2|login\.do/.test(r.text.slice(0, 600))) throw new Error('session lost');
      profile = mergeProfile(profile, parsePortalProfile(r.text));
      const parsed = k === 'timetable' ? parseTimetable(r.text) : k === 'grades' ? parseGrades(r.text) : k === 'attendance' ? parseAttendance(r.text) : parseSportalBoard(r.text);
      if (!parsed.length) errors.push(k + ': nothing parsed'); items.push(...parsed); log(k + ' ' + parsed.length);
    } catch (e) { errors.push(k + ': ' + e.message); }
  }
  return { items, errors, shapes, jar, profile };
}

// ---------- e-class (Canvas) ----------
const ECLASS = 'https://eclass.ks.ac.kr';
const CANVAS = 'https://canvas.ks.ac.kr';
export function nextHop(r) {
  if (r.status >= 300 && r.status < 400 && r.location) return { url: r.location };
  const t = r.text;
  // e-class xn-sso login page: take the integrated (SSO) login link, which completes via the existing econtents/portal session
  if (/\/xn-sso\/login\.php/.test(r.url)) { const a = /href="([^"]*procXn_sso2013LoginGateway[^"]*)"/.exec(t); if (a) return { url: ent(a[1]) }; }
  const form = /<form[^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>[\s\S]*?\.submit\(\)/i.exec(t);
  if (form && /method=["']?post/i.test(form[0])) { const p = new URLSearchParams(); for (const chunk of form[2].split(/<input/i).slice(1)) { const n = /name=["']([^"']+)["']/i.exec(chunk), v = /value=["']([^"']*)["']/i.exec(chunk); if (!n) continue; let val = v ? ent(v[1]) : ''; try { val = decodeURIComponent(val.replace(/\+/g, ' ')); } catch {} p.append(n[1], val); } return { url: new URL(form[1], r.url).href, method: 'POST', body: p.toString() }; }
  const js = /(?:let|var)\s+url\s*=\s*"([^"]+)"/.exec(t) || /location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/.exec(t) || /location\.replace\(\s*['"]([^'"]+)['"]/.exec(t) || /http-equiv=["']?refresh["']?[^>]*url=([^"'>]+)/i.exec(t);
  if (js) { let u = ent(js[1]); const rt = /^https:\/\/portal\.ks\.ac\.kr\/login\.do\?returnURL=(.+)$/.exec(u); if (rt) u = decodeURIComponent(rt[1]); return { url: new URL(u, r.url).href }; }
  return null;
}
export const redact = t => String(t).replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[private key …]').replace(/(loginCryption\(|submitTest\(event,\s*)"[^"]*"/g, '$1"…"').replace(/(submitTest\(event,\s*)'[^']*'/g, "$1'…'").replace(/(result|token|code|password|one_time_password|SAMLResponse|ticket)=([^&"'\s<]+)/gi, '$1=…').replace(/(<input[^>]*value=["'])[^"']*/gi, '$1…').replace(/("(?:result|token|access_token|password)"\s*:\s*")[^"]*/gi, '$1…');
// from_cc ships the Canvas password RSA-encrypted plus the private key; the page's JS (JSEncrypt, PKCS#1 v1.5) decrypts it into the hidden password field and submits
const b64bytes = b => Uint8Array.from(atob(b.replace(/[^A-Za-z0-9+/=]/g, '')), c => c.charCodeAt(0));
const bn = u => u.length ? BigInt('0x' + Array.from(u, x => x.toString(16).padStart(2, '0')).join('')) : 0n;
function derInts(u) { let i = 0; const len = () => { let l = u[i++]; if (l & 0x80) { let k = l & 0x7f; l = 0; while (k--) l = l * 256 + u[i++]; } return l; };
  if (u[i++] !== 0x30) throw new Error('bad key'); len(); const out = []; while (i < u.length && out.length < 4) { if (u[i++] !== 0x02) throw new Error('bad key'); const l = len(); out.push(u.subarray(i, i + l)); i += l; } return out; }
const modpow = (b, e, m) => { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
export function rsaDecrypt(encB64, pem) {
  let body = pem.replace(/-----(BEGIN|END) [A-Z ]*-----/g, ''); let u = b64bytes(body);
  if (/BEGIN PRIVATE KEY/.test(pem)) { // PKCS#8 wrapper: dig out the inner OCTET STRING
    const j = u.findIndex((x, k) => x === 0x04 && u[k + 1] && k > 10 && u[k + 2 + ((u[k + 1] & 0x80) ? (u[k + 1] & 0x7f) : 0)] === 0x30); if (j > 0) { const ll = u[j + 1] & 0x80 ? (u[j + 1] & 0x7f) : 0; u = u.subarray(j + 2 + ll); } }
  const [, n, , d] = derInts(u); const N = bn(n), D = bn(d);
  let h = modpow(bn(b64bytes(encB64)), D, N).toString(16); if (h.length % 2) h = '0' + h;
  const m = Uint8Array.from(h.match(/../g), x => parseInt(x, 16)); // leading 0x00 dropped by BigInt: starts with 0x02
  if (m[0] !== 2) throw new Error('rsa padding'); const z = m.indexOf(0, 1); if (z < 9) throw new Error('rsa padding');
  return new TextDecoder().decode(m.subarray(z + 1));
}
export function fromCcPassword(t) { const m = /loginCryption\(\s*["']([^"']+)["']\s*,\s*["'](-----BEGIN[^"']+)["']/.exec(t || ''); if (!m) return null; return rsaDecrypt(m[1], m[2].replace(/\\n/g, '\n')); }
// a from_cc page that finishes the Canvas login in JS: any form (auto-submitted or not), or a parent/top/window location change
export function fromCcHop(r) {
  const t = r.text || ''; const f = /<form[^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i.exec(t);
  if (f) { const p = new URLSearchParams(); for (const chunk of f[2].split(/<input/i).slice(1)) { const n = /name=["']([^"']+)["']/i.exec(chunk), v = /value=["']([^"']*)["']/i.exec(chunk); if (n) p.append(n[1], v ? ent(v[1]) : ''); }
    if (/loginCryption\(/.test(t)) { const pw = fromCcPassword(t); if (pw == null) throw new Error('from_cc: could not read encrypted password'); p.set('pseudonym_session[password]', pw); }
    return /method=["']?post/i.test(f[0]) ? { url: new URL(ent(f[1]), r.url).href, method: 'POST', body: p.toString() } : { url: new URL(ent(f[1]), r.url).href + (p.toString() ? '?' + p : '') }; }
  const m = /(?:top|parent|window|document)\.location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/.exec(t) || /location\.(?:replace|assign)\(\s*['"]([^'"]+)['"]/.exec(t);
  return m ? { url: new URL(ent(m[1]), r.url).href } : null;
}
export function iframeLogin(r) {
  const m = /iframe\.src\s*=\s*["']([^"']*\/learningx\/login\/from_cc[^"']*)["']/.exec(r.text || '');
  return m ? new URL(ent(m[1]), r.url).href : null;
}
export async function eclassStart(jar, log = () => {}) {
  let hop = { url: ECLASS + '/customs/sso/portal.php' }; let prev; let r; const trail = [];
  for (let i = 0; i < 20 && hop; i++) {
    r = await req(jar, hop.url, { method: hop.method, body: hop.body, referer: prev }); prev = r.url; trail.push((hop.method || 'GET') + ' ' + new URL(r.url).host + new URL(r.url).pathname + ' ' + r.status); log('eclass hop ' + new URL(r.url).host + new URL(r.url).pathname + ' ' + r.status);
    if (/google2fa\/callback|<title>Google OTP/i.test(r.url + r.text.slice(0, 3000)) && /data-result=/.test(r.text)) {
      const g = k => (new RegExp('data-' + k + '="([^"]*)"').exec(r.text) || [])[1] || '';
      return { otp: true, pending: { result: g('result'), user_login: g('user_login'), catalog_url: g('catalog_url') || ECLASS, from: g('from') || 'cc', jar: jar.toJSON() } };
    }
    if (r.url.startsWith(CANVAS) && r.status === 200 && !/login/i.test(new URL(r.url).pathname)) return { otp: false };
    hop = nextHop(r);
  }
  throw Object.assign(new Error('e-class SSO did not reach OTP or Canvas (last ' + (r ? new URL(r.url).pathname + ' ' + r.status : '?') + ')'), { raw: r ? trail.join(' > ') + '\n' + r.url + '\n' + r.text.slice(0, 30000) : '' });
}
// the Canvas SSO chain bounced to the portal login/logout pages: the portal session behind the pending jar is gone
export const portalLost = x => { try { const u = new URL(x.url); return u.hostname === 'portal.ks.ac.kr' && /^\/(logout\.do|login\.do|common\/logout_v2\.jsp|user\/regEpki\.do)/.test(u.pathname); } catch { return false; } };
export async function eclassSubmitOtp(pending, code, log = () => {}, max = 40) {
  const jar = new Jar(pending.jar, max); const tok = jar.get('xn_api_token', 'canvas.ks.ac.kr');
  const fd = new URLSearchParams({ user_login: pending.user_login, one_time_password: code });
  const r = await req(jar, CANVAS + '/learningx/api/v1/google2fa/authenticate', { method: 'POST', body: fd.toString(), referer: CANVAS + '/learningx/google2fa/callback', headers: tok ? { authorization: 'Bearer ' + tok } : {} });
  log('otp ' + r.status);
  if (r.status === 401 || r.status === 403) return { ok: false, wrong: true, status: r.status };
  if (r.status !== 204 && r.status !== 200) return { ok: false, status: r.status };
  const cb = pending.from === 'lx' ? CANVAS + '/learningx/google2fa/login/callback?result=' + pending.result : pending.catalog_url + '/google2fa/login/callback?result=' + pending.result;
  let hop = { url: cb }; let prev = CANVAS + '/learningx/google2fa/callback'; let x;
  const pages = []; let tried = 0; const seenIfr = new Set(); let fromCc = '', landed = 0;
  try {
  for (let i = 0; i < 18 && hop; i++) {
    x = await req(jar, hop.url, { method: hop.method, body: hop.body, referer: prev }); prev = x.url;
    if (portalLost(x)) { log('post-otp portal session lost at ' + new URL(x.url).pathname); return { ok: true, jar, pages, portalLost: true }; }
    log('post-otp hop ' + (hop.method || 'GET') + ' ' + new URL(x.url).host + new URL(x.url).pathname + ' ' + x.status);
    if (x.status === 200) pages.push(x.url.slice(0, 200) + '\n' + x.text.slice(0, 6000));
    const ifr = iframeLogin(x);
    if (ifr && !seenIfr.has(ifr)) { seenIfr.add(ifr); // the callback page opens the Canvas session in a hidden iframe before navigating away
      let h = { url: ifr }, pv = x.url;
      for (let k = 0; k < 6 && h; k++) { const y = await req(jar, h.url, { method: h.method, body: h.body, referer: pv }); pv = y.url; log('iframe hop ' + new URL(y.url).host + new URL(y.url).pathname + ' ' + y.status); if (y.status === 200) pages.push(y.url.slice(0, 200) + '\n' + y.text.slice(0, 6000)); if (y.url.startsWith(CANVAS) && y.status === 200 && !/\/login|google2fa/.test(new URL(y.url).pathname)) break; if (/google2fa\/callback/.test(y.url)) break; if (/\/learningx\/login\/from_cc/.test(y.url)) fromCc = redact(y.url) + ' ' + y.status + '\n' + redact(y.text.slice(0, 4000)); h = nextHop(y) || (/\/learningx\/login\/from_cc/.test(y.url) ? fromCcHop(y) : null); }
    }
    const is2fa = /google2fa\/callback/.test(x.url) && /data-result=/.test(x.text);
    if (is2fa) {
      const g = k => (new RegExp('data-' + k + '="([^"]*)"').exec(x.text) || [])[1] || '';
      const nr = g('result'); const fresh = { result: nr, user_login: g('user_login') || pending.user_login, catalog_url: g('catalog_url') || pending.catalog_url, from: g('from') || 'cc' };
      if (!tried) { tried = 1; // catalog-originated login after a passed OTP: the learningx app's catalogLogin() call
        const t2 = jar.get('xn_api_token', 'canvas.ks.ac.kr');
        const c = await req(jar, CANVAS + '/learningx/api/v1/google2fa/catalog/view_login_callback?result=' + nr, { referer: x.url, headers: { accept: 'application/json', ...(t2 ? { authorization: 'Bearer ' + t2 } : {}) } });
        log('catalogLogin ' + c.status + ' ' + c.text.slice(0, 160).replace(/\s+/g, ' '));
        let next = null; try { const j = JSON.parse(c.text); next = j.url || j.redirect_url || j.location || null; } catch {}
        hop = next ? { url: new URL(next, CANVAS).href } : c.status >= 300 && c.location ? { url: c.location } : { url: fresh.catalog_url + '/google2fa/login/callback?result=' + nr };
        continue; }
      return { ok: true, jar, again: { ...fresh, jar: jar.toJSON() }, pages, fromCc };
    }
    if (x.url.startsWith(CANVAS) && x.status === 200 && !/\/login/.test(new URL(x.url).pathname)) break;
    hop = nextHop(x);
    if (/\/learningx\/login\/from_cc/.test(x.url)) { // from_cc page reached as a top-level hop: capture it and finish the way a browser does
      fromCc = redact(x.url) + ' ' + x.status + ' cookies=' + jar.c.filter(c => /canvas\.ks\.ac\.kr$|ks\.ac\.kr$/.test(c.d)).map(c => c.d + ':' + c.n).join(',') + '\n' + redact(x.text.slice(0, 4000));
      hop = hop || fromCcHop(x); if (!hop && !landed) { landed = 1; hop = { url: CANVAS + '/' }; }
    }
  }
  } catch (e) { if (!e.budget && !/subrequest|timeout|abort/i.test(e.message)) throw e; log('post-otp stopped: ' + e.message); return { ok: true, jar, pages, budget: true }; }
  return { ok: true, jar, pages, fromCc, last: x ? x.url + '\n' + x.text.slice(0, 20000) : '' };
}
async function capi(jar, path) {
  const r = await req(jar, CANVAS + path, { headers: { accept: 'application/json' } });
  if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400)) throw Object.assign(new Error('canvas session expired (' + r.status + (r.location ? ' → ' + new URL(r.location, CANVAS).pathname : '') + ')'), { expired: true });
  if (r.status !== 200) throw new Error('canvas ' + path.split('?')[0] + ' ' + r.status);
  return JSON.parse(r.text.replace(/^while\(1\);/, ''));
}
function canvasEmail(u) {
  for (const e of [u && u.email, u && u.primary_email, u && u.login_id]) {
    const s = String(e || '').trim();
    if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)) return s.toLowerCase();
  }
  return '';
}
export async function canvasInstructors(jar, c) {
  const users = await capi(jar, `/api/v1/courses/${c.id}/users?enrollment_type[]=teacher&include[]=email&per_page=50`);
  const items = [];
  for (const u of users || []) {
    const name = String((u && (u.short_name || u.name)) || '').trim();
    if (!name) continue;
    const email = canvasEmail(u);
    items.push({ source: 'eclass', type: 'instructor', title: name, professor: name, course: c.name, email, url: (u && u.html_url) || (CANVAS + '/courses/' + c.id + '/users/' + u.id), id: 'eci|' + c.id + '|' + u.id });
  }
  return items;
}
// Strict enough to reject prose that merely contains an @, loose enough for dotted, plus-tagged and hyphenated staff addresses.
const EMAIL_RE = /[A-Za-z0-9][A-Za-z0-9._%+'-]{0,63}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z]{2,24})+/g;
const NON_PERSON_LOCAL = /^(?:noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster)(?:[._+-]|$)/i;
const IMAGE_TLD = /\.(?:png|jpe?g|gif|webp|svg|bmp|tiff?|ico)$/i;
function deobfuscateEmails(s) {
  return String(s || '')
    .replace(/&#0*64;|&#x0*40;|&commat;/gi, '@')
    .replace(/\s*\[\s*at\s*\]\s*/gi, '@')
    .replace(/\s*\(\s*at\s*\)\s*/gi, '@')
    .replace(/\s*\{\s*at\s*\}\s*/gi, '@')
    .replace(/([A-Za-z0-9._%+-]+)\s+at\s+([A-Za-z0-9-]+(?:(?:\.|\s*\(dot\)\s*|\s*\[dot\]\s*)[A-Za-z0-9-]+)+)/gi, (_, u, d) => u + '@' + d.replace(/\s*(?:\(dot\)|\[dot\])\s*/gi, '.').replace(/\s+/g, '')); // "kim at ks.ac.kr" only, never "meet at 3pm"
}
// Reads emails from already-stripped text. Returns [{ email, context }] with at most 80 chars of surrounding text.
export function extractEmails(text) {
  const src = deobfuscateEmails(text);
  const out = []; const seen = new Set();
  EMAIL_RE.lastIndex = 0;
  let m;
  while ((m = EMAIL_RE.exec(src))) {
    const email = m[0].toLowerCase().replace(/[.]{2,}/g, '.').replace(/^\.|\.$/g, '');
    if (!email || seen.has(email)) continue;
    const local = email.split('@')[0];
    if (NON_PERSON_LOCAL.test(local)) continue;
    if (/@(?:[^@]*\.)?example\.(?:com|org|net)$/i.test(email)) continue;
    if (IMAGE_TLD.test(email)) continue;
    if (email.length > 254) continue;
    seen.add(email);
    const start = Math.max(0, m.index - 40), end = Math.min(src.length, m.index + m[0].length + 40);
    out.push({ email, context: src.slice(start, end).replace(/\s+/g, ' ').trim().slice(0, 80) });
  }
  return out;
}
// Course syllabus body (staff often publish office hours + email there). Missing / forbidden / broken -> [], expired session throws.
export async function canvasSyllabusEmails(jar, c) {
  try {
    const course = await capi(jar, `/api/v1/courses/${c.id}?include[]=syllabus_body`);
    return extractEmails(txt((course && course.syllabus_body) || ''));
  } catch (e) {
    if (e && e.expired) throw e;
    return [];
  }
}
export async function canvasCourses(jar) {
  const courses = await capi(jar, '/api/v1/users/self/courses?enrollment_state=active&include[]=total_scores&per_page=50'); const items = [];
  for (const c of courses) { const e = (c.enrollments || [])[0] || {}; const score = [e.computed_current_grade, e.computed_current_score != null ? e.computed_current_score + '%' : ''].filter(Boolean).join(' · ');
    if (score) items.push({ source: 'eclass', type: 'grade', title: c.name, course: c.name, score, url: CANVAS + '/courses/' + c.id + '/grades', id: 'ecg|' + c.id }); }
  return { courses: courses.slice(0, 12).map(c => ({ id: c.id, name: c.name })), items };
}
// Course files. Files disabled by the teacher answers 401/403: that is an empty list, not a dead session.
export async function canvasFiles(jar, courseId) {
  const r = await req(jar, CANVAS + `/api/v1/courses/${encodeURIComponent(courseId)}/files?per_page=100`, { headers: { accept: 'application/json' } });
  if (r.status === 401 || r.status === 403) return [];
  if (r.status >= 300 && r.status < 400) throw Object.assign(new Error('canvas session expired (' + r.status + ')'), { expired: true });
  if (r.status !== 200) throw new Error('canvas files ' + r.status);
  try { const j = JSON.parse(r.text.replace(/^while\(1\);/, '')); return Array.isArray(j) ? j : []; } catch { return []; }
}
export async function canvasCourse(jar, courseId) {
  const c = await capi(jar, `/api/v1/courses/${encodeURIComponent(courseId)}`);
  return { id: (c && c.id) || courseId, name: String((c && c.name) || '') };
}
// ---------- LearningX "Weekly Learning" launch ----------
// The module list needs the xn_api_token cookie, and only the tool's own LTI launch mints it: the launch form is signed
// per page load, so the page is fetched and its form posted back unchanged and immediately. The launch only opens the
// module list page — item urls, lecture_attendance/items/view and econtents are never requested here.
const LX_TOOL_ID = 45;
// TEMP diagnostics for the Weekly Learning launch: paths, statuses and cookie NAMES only (no values, no query strings).
const lxlog = (...a) => { try { console.log('[lx]', ...a.map(x => typeof x === 'string' && /^https?:/.test(x) ? new URL(x).pathname : x)); } catch { } };
const onCanvas = u => { try { const x = new URL(u, CANVAS); return x.hostname === 'canvas.ks.ac.kr' || x.hostname.endsWith('.canvas.ks.ac.kr'); } catch { return false; } };
function formAttrs(s) {
  const o = {};
  for (const m of String(s).matchAll(/([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) o[m[1].toLowerCase()] = ent(m[2] ?? m[3] ?? m[4] ?? '');
  return o;
}
// first form on the page whose action launches learningx, with its hidden fields decoded
export function ltiForm(html, base = CANVAS) {
  for (const m of String(html || '').matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const a = formAttrs(m[1]);
    if (!/\/learningx\//i.test(a.action || '')) continue;
    const fields = [];
    for (const i of m[2].matchAll(/<input\b([^>]*)>/gi)) {
      const f = formAttrs(i[1]);
      if (!f.name || (f.type && String(f.type).toLowerCase() !== 'hidden')) continue;
      fields.push([f.name, f.value == null ? '' : f.value]);
    }
    return { action: new URL(a.action, base).href, fields };
  }
  return null;
}
// The Weekly Learning tab of a course: label first, then whichever external tool really launches learningx, then tool 45.
export async function findWeeklyTool(jar, courseId) {
  const home = CANVAS + '/courses/' + encodeURIComponent(courseId);
  let tabs = [];
  try { tabs = await capi(jar, `/api/v1/courses/${encodeURIComponent(courseId)}/tabs`); } catch (e) { if (e && e.expired) throw e; }
  const tools = (Array.isArray(tabs) ? tabs : [])
    .map(t => ({ label: String((t && (t.label || t.title)) || ''), url: String((t && (t.html_url || t.url)) || '') }))
    .filter(t => /\/external_tools\/\d+/.test(t.url));
  const named = tools.find(t => /weekly|주차/i.test(t.label));
  if (named) return named.url;
  for (const t of tools) { const x = await req(jar, new URL(t.url, home).href, { referer: home }).catch(() => null); if (x && /\/learningx\/lti\/modulebuilder/i.test(x.text)) return t.url; }
  return `/courses/${encodeURIComponent(courseId)}/external_tools/${LX_TOOL_ID}`;
}
// POST the tool's form with the course jar, following redirects inside canvas only. Returns true once the jar holds the token.
export async function learningxLaunch(jar, courseId) {
  const home = CANVAS + '/courses/' + encodeURIComponent(courseId);
  const pageUrl = new URL(await findWeeklyTool(jar, courseId), home).href;
  const page = await req(jar, pageUrl, { referer: home });
  lxlog('page', page.status, pageUrl, 'forms=' + (String(page.text).match(/<form\b/gi) || []).length, 'lx=' + /\/learningx\//i.test(page.text));
  if (page.status >= 300 && page.status < 400) throw Object.assign(new Error('canvas session expired (' + page.status + ')'), { expired: true });
  const form = ltiForm(page.text, page.url);
  // only the Weekly Learning module list (modulebuilder) is ever launched; never an attendance or lecture tool
  lxlog('form', form ? form.action : 'none', 'fields=' + (form ? form.fields.length : 0));
  if (!form || !onCanvas(form.action) || !/\/learningx\/lti\/modulebuilder/i.test(form.action)) return false;
  let hop = { url: form.action, method: 'POST', body: new URLSearchParams(form.fields).toString() };
  let prev = pageUrl;
  for (let i = 0; i < 5 && hop; i++) {
    if (!onCanvas(hop.url)) return false;
    const x = await req(jar, hop.url, { method: hop.method || 'GET', body: hop.body, referer: prev });
    lxlog('hop', i, hop.method || 'GET', x.status, hop.url, '->', x.location || '', 'cookies=' + jar.c.filter(c => /canvas/.test(c.d)).map(c => c.n).join(','), 'snip=' + String(x.text).replace(/\s+/g, ' ').replace(/[A-Za-z0-9_-]{24,}/g, '#').slice(0, 160));
    prev = x.url;
    if (x.status >= 300 && x.status < 400 && x.location) {
      let path = ''; try { path = new URL(x.location).pathname; } catch { }
      if (/^\/login/i.test(path)) throw Object.assign(new Error('canvas session expired (' + x.status + ')'), { expired: true });
      hop = { url: x.location }; continue;
    }
    hop = null;
  }
  return !!jar.get('xn_api_token', 'canvas.ks.ac.kr');
}
// LearningX weekly modules (used by courses that disable Files). The Bearer token comes from the Weekly Learning launch;
// a stale one is dropped, relaunched and retried once. Failure is never a thrown list: source B is just unavailable.
// Item urls are returned, never fetched.
export async function weeklyModules(jar, courseId) {
  const path = `/learningx/api/v1/courses/${encodeURIComponent(courseId)}/modules`;
  const tok = () => jar.get('xn_api_token', 'canvas.ks.ac.kr');
  const ask = t => req(jar, CANVAS + path, { headers: { accept: 'application/json', authorization: 'Bearer ' + t } });
  const launch = async () => { try { return await learningxLaunch(jar, courseId); } catch (e) { if (e && e.expired) throw e; return false; } };
  let t = tok();
  lxlog('start', courseId, 'hasToken=' + !!t);
  if (!t) { await launch(); t = tok(); lxlog('afterLaunch', 'hasToken=' + !!t); }
  if (!t) return { unavailable: 'token' };
  const bad = st => st === 400 || st === 401 || st === 403; // a stale or foreign token answers 400 here, not only 401
  let r = await ask(t); lxlog('modules', r.status, bad(r.status) ? String(r.text).replace(/\s+/g, ' ').slice(0, 160) : '');
  if (bad(r.status)) { jar.drop('xn_api_token'); await launch(); t = tok(); lxlog('relaunch', 'hasToken=' + !!t); if (!t) return { unavailable: 'token' }; r = await ask(t); lxlog('modules2', r.status, bad(r.status) ? String(r.text).replace(/\s+/g, ' ').slice(0, 160) : ''); }
  if (bad(r.status)) return { unavailable: 'token' };
  if (r.status !== 200) return { unavailable: 'status ' + r.status };
  try { const j = JSON.parse(r.text.replace(/^while\(1\);/, '')); return { weeks: Array.isArray(j) ? j : [] }; } catch { return { unavailable: 'json' }; }
}
export async function canvasAssignments(jar, c) {
  const items = []; const as = await capi(jar, `/api/v1/courses/${c.id}/assignments?include[]=submission&order_by=due_at&per_page=50`);
  for (const a of as) { const sub = a.submission || {}; const graded = sub.score != null;
    if (!a.due_at && !graded) continue; if (a.due_at && Date.parse(a.due_at) < Date.now() - 30 * 864e5 && !graded) continue;
    items.push({ source: 'eclass', type: graded ? 'grade' : 'assignment', title: a.name, course: c.name, due: a.due_at || '', url: a.html_url, status: sub.workflow_state || '', score: graded ? sub.score + (a.points_possible ? '/' + a.points_possible : '') : '', id: 'eca|' + a.id }); }
  return items;
}
export async function canvasAnnouncements(jar, courses) {
  const cname = {}; for (const c of courses) cname[c.id] = c.name; const codes = courses.map(c => 'context_codes[]=course_' + c.id).join('&'); if (!codes) return [];
  return (await capi(jar, '/api/v1/announcements?' + codes + '&per_page=30')).map(n => {
    const body = txt(n.message || ''); const emails = extractEmails(body);
    return { source: 'eclass', type: 'announcement', title: n.title, course: cname[(n.context_code || '').replace('course_', '')] || '', date: (n.posted_at || '').slice(0, 10), url: n.html_url, desc: body.slice(0, 600), ...(emails.length ? { emails } : {}), id: 'ecn|' + n.id };
  });
}
// one hop chain from e-class to a Canvas session (used after the portal session is refreshed); stops on portal login pages / loops
export async function lmsHop(jar, log = () => {}) {
  let hop = { url: ECLASS + '/redirect/lms' }; let prev = ECLASS + '/'; const seen = {};
  for (let i = 0; i < 20 && hop; i++) { const k = (hop.method || 'GET') + hop.url; if ((seen[k] = (seen[k] || 0) + 1) > 2) return { loop: true };
    const x = await req(jar, hop.url, { method: hop.method, body: hop.body, referer: prev }); prev = x.url; log('lms hop ' + new URL(x.url).host + new URL(x.url).pathname + ' ' + x.status);
    if (portalLost(x)) return { portalLost: true };
    if (/google2fa\/callback/.test(x.url) && /data-result=/.test(x.text)) { const g = k => (new RegExp('data-' + k + '="([^"]*)"').exec(x.text) || [])[1] || ''; return { otp: { result: g('result'), user_login: g('user_login'), catalog_url: g('catalog_url') || ECLASS, from: g('from') || 'cc' } }; }
    if (x.url.startsWith(CANVAS) && x.status === 200 && !/\/login/.test(new URL(x.url).pathname)) return { ok: true };
    hop = nextHop(x); }
  return { ok: false };
}
export async function canvasAlive(jar) { const r = await req(jar, CANVAS + '/api/v1/users/self', { headers: { accept: 'application/json' } }); return r.status === 200; }
export async function scrapeCanvas(jar, log = () => {}) {
  const items = []; const errors = [];
  const courses = await capi(jar, '/api/v1/users/self/courses?enrollment_state=active&include[]=total_scores&per_page=50');
  const cname = {}; for (const c of courses) { cname[c.id] = c.name;
    const e = (c.enrollments || [])[0] || {}; const score = [e.computed_current_grade, e.computed_current_score != null ? e.computed_current_score + '%' : ''].filter(Boolean).join(' · ');
    if (score) items.push({ source: 'eclass', type: 'grade', title: c.name, course: c.name, score, url: CANVAS + '/courses/' + c.id + '/grades', id: 'ecg|' + c.id }); }
  log('courses ' + courses.length);
  for (const c of courses.slice(0, 12)) {
    try { const as = await capi(jar, `/api/v1/courses/${c.id}/assignments?include[]=submission&order_by=due_at&per_page=50`);
      for (const a of as) { const sub = a.submission || {}; const graded = sub.score != null;
        if (!a.due_at && !graded) continue; if (a.due_at && Date.parse(a.due_at) < Date.now() - 30 * 864e5 && !graded) continue;
        items.push({ source: 'eclass', type: graded ? 'grade' : 'assignment', title: a.name, course: c.name, due: a.due_at || '', url: a.html_url, status: sub.workflow_state || '', score: graded ? sub.score + (a.points_possible ? '/' + a.points_possible : '') : '', id: 'eca|' + a.id }); }
    } catch (e) { if (e.expired) throw e; errors.push(c.name + ': ' + e.message); }
  }
  try { const codes = courses.map(c => 'context_codes[]=course_' + c.id).join('&');
    if (codes) for (const n of await capi(jar, '/api/v1/announcements?' + codes + '&per_page=30'))
      items.push({ source: 'eclass', type: 'announcement', title: n.title, course: cname[(n.context_code || '').replace('course_', '')] || '', date: (n.posted_at || '').slice(0, 10), url: n.html_url, desc: txt(n.message || '').slice(0, 600), id: 'ecn|' + n.id });
  } catch (e) { if (e.expired) throw e; errors.push('announcements: ' + e.message); }
  return { items, errors };
}

export async function probe(env, list) {
  const jar = new Jar(); const trail = [];
  if (!env.KS_PORTAL_ID || !env.KS_PORTAL_PASSWORD) throw new Error('no portal credentials');
  try { await portalLogin(jar, env.KS_PORTAL_ID, env.KS_PORTAL_PASSWORD, m => trail.push(m)); } catch (e) { e.message += ' | trail: ' + trail.join(' > ') + ' | cookies: ' + jar.c.map(c => c.d + ':' + c.n).join(','); throw e; }
  const out = [{ trail }];
  for (const p of list.slice(0, 12)) { try { const r = p.follow === false ? await req(jar, p.url, { method: p.method, body: p.body, referer: p.referer || MENU, headers: p.headers || {} }) : await follow(jar, p.url, p.referer || MENU);
    out.push({ url: p.url, status: r.status, final: r.url, location: r.location, ct: r.ct, raw: r.text.slice(0, p.max || 40000) }); } catch (e) { out.push({ url: p.url, error: e.message }); } }
  await portalLogout(jar); return out;
}
export async function portalLogout(jar) { try { await req(jar, PORTAL + '/common/logout_v2.jsp', { timeout: 8000 }); } catch {} }

export function portalReasonCode(err) {
  err = String(err || '');
  if (/rejected/.test(err)) return 'rejected';
  if (/duplicate/.test(err)) return 'duplicate';
  if (/menu not available/.test(err)) return 'menu';
  if (/agentProc/.test(err)) return 'sso';
  if (/timeout|abort|HTTP \d{3}|unavailable|fetch/i.test(err)) return 'down';
  return 'failed';
}
const PORTAL_REASON_EN = {
  rejected: 'The portal rejected the password. Sign in again with your current portal password.',
  duplicate: 'The portal is signed in somewhere else (it allows one session). Log out of the portal on other devices, then sync again in 30 min.',
  menu: 'Password OK, but the portal did not open its menu after sign-in (portal-side hiccup). Try again after the 30-min gap.',
  sso: 'The university portal didn’t finish signing you in. Wait a few minutes, then try again.',
  down: 'The university portal isn’t responding right now. Wait a few minutes, then try again.',
  failed: 'The university portal couldn’t complete this sign-in. Wait a few minutes, then try again.',
};
export function portalReason(err) {
  const code = portalReasonCode(err);
  if (code === 'failed' && String(err || '').trim()) return PORTAL_REASON_EN.failed;
  return PORTAL_REASON_EN[code] || PORTAL_REASON_EN.failed;
}
