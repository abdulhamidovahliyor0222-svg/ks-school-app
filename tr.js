// Korean -> English for display. Fixed dictionary first, then Workers AI (m2m100), cached in KV forever.
export const DICT = { '출석': 'Present', '지각': 'Late', '조퇴': 'Left early', '결석': 'Absent', '공결': 'Excused', '학기': 'Semester', '학년도': 'Academic year', '1학기': 'Spring semester', '2학기': 'Fall semester', '여름학기': 'Summer session', '겨울학기': 'Winter session',
  '전공': 'Major', '전공필수': 'Major required', '전공선택': 'Major elective', '교양': 'General education', '교양필수': 'General ed. required', '교양선택': 'General ed. elective', '일반선택': 'Free elective', '이론': 'Lecture', '실습': 'Practice', '이론+실습': 'Lecture + practice',
  '학점': 'Credits', '성적': 'Grades', '평점': 'GPA', '공지': 'Notice', '공지사항': 'Notices', '학사': 'Academic', '장학': 'Scholarship', '장학금': 'Scholarship', '휴강': 'Class cancelled', '보강': 'Make-up class', '시험': 'Exam', '중간고사': 'Midterm exam', '기말고사': 'Final exam', '과제': 'Assignment', '제출': 'Submitted', '미제출': 'Not submitted', '교수': 'Professor', '패스': 'Pass', '이수': 'Completed' };
const HAN = /[\uAC00-\uD7A3]/;
export const hasKo = s => HAN.test(String(s || ''));
async function h(s) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
export async function tr(env, s, budget) {
  s = String(s || '').trim(); if (!hasKo(s)) return s;
  if (DICT[s]) return DICT[s];
  const key = 'tr2:' + await h(s); const c = await env.KV.get(key); if (c != null) return c;
  if (!env.AI || budget.n <= 0) return s; budget.n--;
  const out = await llm(env, s); if (!out) return s;
  await env.KV.put(key, out); return out;
}
const FIELDS = ['title', 'course', 'professor', 'room', 'desc', 'status', 'label', 'score'];
// Mutates items: English in the field, original Korean kept in it.ko[field]. Returns number of fields changed.
export async function translateItems(env, list, budget = { n: 80 }) {
  const jobs = []; let n = 0;
  for (const it of list) { if (!it) continue; if (it.ko && it.trv !== 2) { Object.assign(it, it.ko); delete it.ko; n++; } it.trv = 2; for (const f of FIELDS) if (hasKo(it[f])) jobs.push([it, f]); }
  for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map(async ([it, f]) => { const en = await tr(env, it[f], budget); if (en !== it[f]) { it.ko = { ...(it.ko || {}), [f]: it[f] }; it[f] = en; n++; } }));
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
