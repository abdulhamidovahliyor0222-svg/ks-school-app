// Korean -> English for display. Fixed dictionary first, then LG K-EXAONE 2.5 (batched), then Workers AI; cached forever (D1 tr_cache, KV fallback).
export const DICT = { '출석': 'Present', '지각': 'Late', '조퇴': 'Left early', '결석': 'Absent', '공결': 'Excused', '학기': 'Semester', '학년도': 'Academic year', '1학기': 'Spring semester', '2학기': 'Fall semester', '여름학기': 'Summer session', '겨울학기': 'Winter session',
  '전공': 'Major', '전공필수': 'Major required', '전공선택': 'Major elective', '교양': 'General education', '교양필수': 'General ed. required', '교양선택': 'General ed. elective', '일반선택': 'Free elective', '이론': 'Lecture', '실습': 'Practice', '이론+실습': 'Lecture + practice',
  '학점': 'Credits', '성적': 'Grades', '평점': 'GPA', '공지': 'Notice', '공지사항': 'Notices', '학사': 'Academic', '장학': 'Scholarship', '장학금': 'Scholarship', '휴강': 'Class cancelled', '보강': 'Make-up class', '시험': 'Exam', '중간고사': 'Midterm exam', '기말고사': 'Final exam', '과제': 'Assignment', '제출': 'Submitted', '미제출': 'Not submitted', '교수': 'Professor', '패스': 'Pass', '이수': 'Completed' };
const HAN = /[\uAC00-\uD7A3]/;
export const hasKo = s => HAN.test(String(s || ''));
async function h(s) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Cache hashes for the Korean strings an item carries (used to forget a user's private text from tr_cache on delete).
export async function trHashes(list) {
  const out = [];
  for (const it of list || []) {
    if (!it) continue;
    const strings = [...FIELDS.map(f => it[f]), ...Object.values(it.ko || {})];
    for (const s of strings) if (typeof s === 'string' && hasKo(s)) out.push(await h(s.trim()));
  }
  return out;
}
const memo = new Map();
async function cacheGet(env, key) {
  if (memo.has(key)) return memo.get(key);
  let v = null;
  if (env.DB) { try { const r = await env.DB.prepare('SELECT en FROM tr_cache WHERE h = ?1').bind(key).first(); v = r ? r.en : null; } catch {} }
  if (v == null && env.KV) v = await env.KV.get('tr2:' + key); // legacy KV cache (read-only once D1 is bound)
  if (v != null) memo.set(key, v); return v;
}
async function cachePut(env, key, en, src) {
  memo.set(key, en);
  if (env.DB) { try { await env.DB.prepare('INSERT OR REPLACE INTO tr_cache (h, en, src, created_at) VALUES (?1, ?2, ?3, ?4)').bind(key, en, src, Date.now()).run(); return; } catch {} }
  if (env.KV) await env.KV.put('tr2:' + key, en);
}
export async function tr(env, s, budget) {
  s = String(s || '').trim(); if (!hasKo(s)) return s;
  if (DICT[s]) return DICT[s];
  const key = await h(s); const c = await cacheGet(env, key); if (c != null) return c;
  if (budget.n <= 0) return s; budget.n--;
  const ex = await exaoneBatch(env, [s]); let out = ex && ex[0]; let src = 'exaone';
  if (!out) { out = await llm(env, s); src = 'workers-ai'; }
  if (!out) return s;
  await cachePut(env, key, out, src); return out;
}
const FIELDS = ['title', 'course', 'professor', 'room', 'desc', 'status', 'label', 'score'];
// Mutates items: English in the field, original Korean kept in it.ko[field]. Returns number of fields changed.
// Uncached strings are translated in batches by LG K-EXAONE (best Korean understanding), then Workers AI as fallback.
export async function translateItems(env, list, budget = { n: 80 }) {
  const jobs = []; let n = 0;
  const mark = () => { for (const it of list) if (it && it.ko && Object.keys(it.ko).some(k => it.ko[k] && it.ko[k] !== it[k])) it.tr = true; };
  for (const it of list) { if (!it) continue; if (it.ko && it.trv !== 2) { Object.assign(it, it.ko); delete it.ko; n++; } it.trv = 2; for (const f of FIELDS) if (hasKo(it[f])) jobs.push([it, f]); }
  if (!jobs.length) { mark(); return n; }
  const uniq = [...new Set(jobs.map(([it, f]) => String(it[f]).trim()))].filter(s => !DICT[s]);
  const keyOf = new Map(); const done = new Map();
  for (const s of uniq) { const k = await h(s); keyOf.set(s, k); const c = await cacheGet(env, k); if (c != null) done.set(s, c); }
  const todo = uniq.filter(s => !done.has(s)).slice(0, Math.max(0, budget.n)); budget.n -= todo.length;
  for (let i = 0; i < todo.length; i += EX_BATCH) {
    const part = todo.slice(i, i + EX_BATCH); const res = await exaoneBatch(env, part);
    for (let j = 0; j < part.length; j++) if (res && res[j]) { done.set(part[j], res[j]); await cachePut(env, keyOf.get(part[j]), res[j], 'exaone'); }
  }
  const rest = todo.filter(s => !done.has(s));
  for (let i = 0; i < rest.length; i += 8) await Promise.all(rest.slice(i, i + 8).map(async s => { const out = await llm(env, s); if (out) { done.set(s, out); await cachePut(env, keyOf.get(s), out, 'workers-ai'); } }));
  for (const [it, f] of jobs) { const src = String(it[f]).trim(); const en = DICT[src] || done.get(src); if (en && en !== it[f]) { it.ko = { ...(it.ko || {}), [f]: it[f] }; it[f] = en; it.tr = true; n++; } }
  mark();
  return n;
}

const GLOSS = Object.entries(DICT).map(([k, v]) => k + '=' + v).join('; ') + '; 경성대학교=Kyungsung University; 교과목=course; 수강신청=course registration; 휴학=leave of absence; 복학=return to school; 외국인 유학생=international students; 비교과=extracurricular';
export const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast']; // dropped @cf/qwen/qwen3-30b-a3b-fp8 (CF deprecate Nov 20 2026)
const SYS = 'Translate this Korean university notice text to natural English. Keep personal names, course codes, numbers, dates and URLs unchanged; romanize Korean personal names. Glossary: ' + GLOSS + '. Reply with only the English translation, nothing else.';
const clean = t => String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^["“]|["”]$/g, '').trim();
async function llm(env, s) {
  for (const m of MODELS) {
    try { const r = await env.AI.run(m, { messages: [{ role: 'system', content: SYS }, { role: 'user', content: s.slice(0, 3000) }], max_tokens: 1024, temperature: 0.1 });
      const t = clean(r && (r.response ?? (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content)));
      if (t && !hasKo(t.replace(/\([^)]*\)/g, ''))) return t; if (t && t !== s) return t; } catch {}
  }
  try { const r = await env.AI.run('@cf/meta/m2m100-1.2b', { text: s.slice(0, 1500), source_lang: 'korean', target_lang: 'english' }); const t = String((r && r.translated_text) || '').trim(); return t && t !== s ? t : ''; } catch { return ''; }
}

// ---- LG K-EXAONE 2.5 (OpenAI-compatible). Key = EXAONE_API_KEY Worker secret; never logged or returned. Free tier: ~1 req/s.
const EXAONE_URL = 'https://api.exaone.ai/v1/chat/completions', EXAONE_MODEL = 'k-exaone_v2.5', EX_BATCH = 12, EX_GAP_MS = 1050;
let exLast = 0, exDownUntil = 0;
// The free tier allows ~1 request/second per KEY, not per isolate. A short KV lease makes parallel isolates (different
// students, different colos) queue behind each other instead of each thinking it is alone. Best effort by design.
const EX_LEASE = 'tr:ex:lease';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function paceShared(env) {
  const local = exLast + EX_GAP_MS - Date.now();
  if (local > 0) await sleep(Math.min(local, EX_GAP_MS * 2));
  if (env.KV) {
    try {
      for (let i = 0; i < 3; i++) {
        const lease = +(await env.KV.get(EX_LEASE) || 0);
        const gap = lease + EX_GAP_MS - Date.now();
        if (gap <= 0) break;
        await sleep(Math.min(gap, EX_GAP_MS));
      }
      await env.KV.put(EX_LEASE, String(Date.now() + EX_GAP_MS), { expirationTtl: 60 });
    } catch { }
  }
  exLast = Date.now();
}
const EX_SYS = 'You translate Korean text from Kyungsung University (Busan, Korea) portals for international students. Translate each string in the JSON array into natural, concise English. Keep course codes, numbers, dates, times, room numbers and URLs unchanged; romanize Korean personal names (e.g. 김민수 -> Kim Min-su). Use these glossary terms: ' + GLOSS + '. Reply with ONLY a JSON array of English strings, same length and order as the input.';
export async function exaoneBatch(env, arr) {
  if (!env.EXAONE_API_KEY || !arr.length) return null;
  const exp = Date.parse(env.EXAONE_KEY_EXPIRES || '2026-12-06T00:00:00+09:00'); if (isFinite(exp) && Date.now() > exp) return null;
  if (Date.now() < exDownUntil) return null;
  await paceShared(env);
  try {
    const r = await fetch(EXAONE_URL, { method: 'POST', signal: AbortSignal.timeout(25000), headers: { authorization: 'Bearer ' + env.EXAONE_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ model: EXAONE_MODEL, messages: [{ role: 'system', content: EX_SYS }, { role: 'user', content: JSON.stringify(arr.map(s => s.slice(0, 1500))) }], max_tokens: 600 + 220 * arr.length, reasoning_effort: 'low', temperature: 0.1, stream: false }) });
    if (!r.ok) { if (r.status === 401 || r.status === 403) exDownUntil = Date.now() + 3600e3; else if (r.status === 429 || r.status >= 500) exDownUntil = Date.now() + 60e3; console.warn('exaone status ' + r.status); return null; }
    const j = await r.json(); const t = clean((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
    const m = /\[[\s\S]*\]/.exec(t); if (!m) return arr.length === 1 && t && !hasKo(t) ? [t] : null;
    const out = JSON.parse(m[0]); if (!Array.isArray(out) || out.length !== arr.length) return null;
    return out.map((x, i) => { const e = String(x == null ? '' : x).trim(); return e && e !== arr[i] && !hasKo(e.replace(/\([^)]*\)/g, '')) ? e : (e && e !== arr[i] ? e : ''); });
  } catch { exDownUntil = Date.now() + 30e3; return null; }
}
