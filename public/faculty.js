// Kyungsung public faculty directory + safe name matching (no guessed emails).
// Lookups use an index so opening Contacts stays instant (never scan all people per name).
(function (g) {
'use strict';

let PEOPLE = [];
let INDEX = new Map();

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const TITLE_RE = /^(prof(essor)?|dr|phd|ph\.d|mr|ms|mrs|miss|sir|선생님|교수님?|강사|조교수|부교수|겸임교수|초빙교수|외래교수|명예교수|전임|방문교수)\.?\s+/i;
const TITLE_TAIL_RE = /,?\s*(ph\.?d\.?|professor|assistant professor|associate professor|visiting professor|lecturer|dean|ph\.d)\s*$/i;
const WEAK = new Set(['kim','lee','park','choi','jung','jeong','cho','jo','nam','oh','han','lim','yoon','yun','shin','seo','kang','jang','ahn','min','song','hong','hwang','you','yu','ryu','kwon','yoo','cheon','son','professor','prof','doctor','dr','lecturer']);
const GARBAGE = /please provide|the input is empty|text to translate|student election|not translated|undefined|null|^n\/?a$|^unknown$|^tbd$|^none$/i;

// Revised Romanization of Hangul syllables, used only to compare a Korean
// directory name with a romanized attendance spelling (e.g. 나일주드러디).
const ICHO = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const IJUNG = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
const IJONG = ['','k','k','ks','n','nj','nh','t','l','lk','lm','lb','ls','lt','lp','lh','m','p','ps','t','t','ng','t','t','k','t','p','t'];
function romanizeKo(s) {
  let out = '';
  for (const ch of String(s || '')) {
    const c = ch.codePointAt(0);
    if (c >= 0xac00 && c <= 0xd7a3) {
      const x = c - 0xac00;
      out += ICHO[Math.floor(x / 588)] + IJUNG[Math.floor((x % 588) / 28)] + IJONG[x % 28];
    } else out += ch;
  }
  return out;
}

function fold(s) {
  return String(s || '').toLowerCase()
    .replace(/gyeong/g, 'kyung')
    .replace(/[\u2019'`ʼ]/g, '')
    .replace(/[^a-z0-9가-힣]+/g, '');
}

function stripTitle(s) {
  let t = String(s || '').trim();
  for (let i = 0; i < 4; i++) {
    const n = t.replace(TITLE_RE, '').replace(TITLE_TAIL_RE, '').replace(/[(),]/g, ' ').trim();
    if (n === t) break;
    t = n;
  }
  return t;
}

function tokens(s) {
  const t = stripTitle(s).replace(/[._]/g, ' ').replace(/[-–—]/g, ' ');
  return t.split(/\s+/).map(x => x.trim()).filter(Boolean).map(x => x.toLowerCase());
}

function tokenKey(tok) { return fold(tok); }

function officialEmail(s) {
  const e = String(s || '').trim().replace(/^mailto:/i, '').toLowerCase();
  if (!e || !EMAIL_RE.test(e)) return '';
  if (e === '@ks.ac.kr' || e.endsWith('@@') || e.split('@').length !== 2) return '';
  return e;
}

function isPlausibleProfessorName(s) {
  const t = stripTitle(s);
  if (!t || t.length < 2 || t.length > 80) return false;
  if (GARBAGE.test(t)) return false;
  if (EMAIL_RE.test(t) || /https?:/i.test(t)) return false;
  if (!/[A-Za-z가-힣]/.test(t)) return false;
  if ((t.match(/\s+/g) || []).length > 10) return false;
  if (/[.!?]{2,}/.test(t) && t.length > 40) return false;
  return true;
}

function compactName(s) {
  const ko = fold(stripTitle(s).replace(/[A-Za-z0-9].*$/, '') || '');
  const all = fold(romanizeKo(stripTitle(s)));
  return { ko, all, tokens: tokens(s).map(tokenKey).filter(Boolean) };
}

function tokenSetEqual(a, b) {
  if (a.length !== b.length || !a.length) return false;
  const sb = new Set(b);
  return a.every(x => sb.has(x));
}

function tokenSubset(short, long) {
  if (!short.length || short.length > long.length) return false;
  const sl = new Set(long);
  return short.every(x => sl.has(x));
}

function strongTokens(toks) { return toks.filter(t => t.length >= 2 && !WEAK.has(t)); }

function indexKeys(name) {
  const c = compactName(name);
  const keys = [];
  if (c.all) keys.push('all:' + c.all);
  if (c.ko) keys.push('ko:' + c.ko);
  const folded = fold(stripTitle(name));
  if (folded) keys.push('fold:' + folded);
  if (c.tokens.length) keys.push('tok:' + [...c.tokens].sort().join('|'));
  const strong = strongTokens(c.tokens);
  if (strong.length >= 2) keys.push('strong:' + [...strong].sort().join('|'));
  return keys;
}

function addIndex(key, person) {
  if (!key) return;
  let arr = INDEX.get(key);
  if (!arr) INDEX.set(key, arr = []);
  if (arr.indexOf(person) < 0) arr.push(person);
}

function buildIndex() {
  INDEX = new Map();
  for (const p of PEOPLE) {
    for (const n of (p.names || (p.name ? [p.name] : []))) {
      for (const k of indexKeys(n)) addIndex(k, p);
    }
  }
}

function peopleForName(name) {
  const found = [];
  const seen = new Set();
  for (const k of indexKeys(name)) {
    const arr = INDEX.get(k);
    if (!arr) continue;
    for (const p of arr) {
      if (seen.has(p)) continue;
      seen.add(p);
      found.push(p);
    }
  }
  return found;
}

function directSame(a, b, opts) {
  if (!a || !b) return false;
  const sameCourse = !!(opts && opts.sameCourse);
  const A = compactName(a), B = compactName(b);
  if (A.all && A.all === B.all) return true;
  if (A.ko && B.ko && A.ko === B.ko) return true;
  if (tokenSetEqual(A.tokens, B.tokens)) return true;
  if (A.all && B.all && A.all.length >= 8 && A.all === B.all) return true;
  const sa = strongTokens(A.tokens), sb = strongTokens(B.tokens);
  if (sa.length && sb.length && tokenSetEqual(sa, sb)) return true;
  if (sameCourse) {
    const [sh, lg] = A.tokens.length <= B.tokens.length ? [A.tokens, B.tokens] : [B.tokens, A.tokens];
    if (tokenSubset(sh, lg)) {
      const strong = strongTokens(sh);
      if (strong.length >= 2) return true;
      if (strong.length === 1 && strong[0].length >= 5) return true;
    }
  }
  return false;
}

function aliasNames(name) {
  const out = [name];
  for (const p of peopleForName(name)) {
    for (const n of (p.names || [])) if (out.indexOf(n) < 0) out.push(n);
  }
  return out;
}

// sameCourse: slightly looser, for merging attendance spellings of the same class.
function sameProfessorName(a, b, opts) {
  if (directSame(a, b, opts)) return true;
  const A = aliasNames(a), B = aliasNames(b);
  for (const x of A) for (const y of B) {
    if (x === a && y === b) continue;
    if (directSame(x, y, opts) || directSame(a, y, opts) || directSame(x, b, opts)) return true;
  }
  return false;
}

function setDirectory(list) {
  PEOPLE = Array.isArray(list) ? list : [];
  buildIndex();
}

function lookupPeople(name) {
  if (!isPlausibleProfessorName(name)) return [];
  const hits = peopleForName(name).filter(p => {
    const names = p.names || (p.name ? [p.name] : []);
    return names.some(n => sameProfessorName(name, n) || fold(stripTitle(n)) === fold(stripTitle(name)) || (() => {
      const a = fold(romanizeKo(stripTitle(n))), b = fold(romanizeKo(stripTitle(name)));
      return a && b && a.length >= 8 && a === b;
    })());
  });
  const seen = new Set();
  return hits.filter(p => { const k = (p.email || '') + '|' + (p.names || []).join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
}

function matchProfessorEmail(name) {
  const hits = lookupPeople(name);
  if (hits.length !== 1) return null;
  const p = hits[0];
  if (p.conflict || !p.email) return null;
  const email = officialEmail(p.email);
  if (!email) return null;
  const ok = (p.names || []).some(n => {
    if (fold(stripTitle(n)) === fold(stripTitle(name))) return true;
    if (sameProfessorName(name, n)) return true;
    const a = fold(romanizeKo(stripTitle(n))), b = fold(romanizeKo(stripTitle(name)));
    if (a && b && a.length >= 8 && a === b) return true;
    return false;
  });
  if (!ok) return null;
  return { email, source: (p.sources || [])[0] || '', names: p.names, dept: p.dept || '' };
}

const api = {
  EMAIL_RE, officialEmail, isPlausibleProfessorName, sameProfessorName, stripTitle,
  tokens, fold, romanizeKo, matchProfessorEmail, lookupPeople, setDirectory,
  get directory() { return PEOPLE; }
};

g.KSFaculty = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
