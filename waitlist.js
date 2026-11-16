// University selection and the "notify me when ready" waitlist. Only the `ks` adapter may attempt a portal login.
import { getUniversity, isUniversityReady, universitiesPublic, REGION_ORDER } from './universities.js';
import { getUser, touchUser } from './store.js';

const pub = u => u ? { id: u.id, nameEn: u.nameEn, nameKo: u.nameKo, region: u.region, ready: !!u.ready } : null;

export function catalog() { return { regions: REGION_ORDER, universities: universitiesPublic() }; }

// Derive the public university / lang from an already-read users row, so callers can share one read.
export function universityFromRow(row) {
  return pub(getUniversity(row && row.university_id));
}

export function langFromRow(row) {
  const lang = row && row.lang;
  return lang === 'uz' || lang === 'ru' || lang === 'en' ? lang : null;
}

export async function userUniversity(env, uid) {
  return universityFromRow(await getUser(env, uid));
}

export async function userLang(env, uid) {
  return langFromRow(await getUser(env, uid));
}

export async function setUserLang(env, uid, lang) {
  const L = lang === 'uz' || lang === 'ru' ? lang : 'en';
  await touchUser(env, uid, { lang: L });
  return { ok: true, lang: L };
}

export async function setUserUniversity(env, uid, id) {
  const u = getUniversity(id);
  if (!u) return { ok: false, error: 'unknown' };
  if (!u.ready) return { ok: false, error: 'not_ready', university: pub(u) };
  await touchUser(env, uid, { university_id: u.id });
  return { ok: true, university: pub(u) };
}

export async function addWaitlist(env, uid, id) {
  const u = getUniversity(id);
  if (!u) return { ok: false, error: 'unknown' };
  if (u.ready) return { ok: false, error: 'already_ready', university: pub(u) };
  if (env.DB) {
    await env.DB.prepare(
      'INSERT INTO university_waitlist (uid, university_id, created_at) VALUES (?1, ?2, ?3) ON CONFLICT(uid, university_id) DO NOTHING'
    ).bind(String(uid), u.id, Date.now()).run();
  } else if (env.KV) {
    await env.KV.put('waitlist:' + uid + ':' + u.id, String(Date.now()));
  }
  return { ok: true, notified: true, university: pub(u) };
}

export async function userWaitlist(env, uid) {
  if (env.DB) {
    const r = await env.DB.prepare('SELECT university_id FROM university_waitlist WHERE uid = ?1').bind(String(uid)).all();
    return (r.results || []).map(x => x.university_id);
  }
  if (!env.KV || !env.KV.list) return [];
  const r = await env.KV.list({ prefix: 'waitlist:' + uid + ':' });
  return (r.keys || []).map(k => k.name.slice(('waitlist:' + uid + ':').length));
}

export async function wipeWaitlist(env, uid) {
  if (env.DB) {
    try { await env.DB.prepare('DELETE FROM university_waitlist WHERE uid = ?1').bind(String(uid)).run(); }
    catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
    return;
  }
  if (!env.KV || !env.KV.list) return;
  const r = await env.KV.list({ prefix: 'waitlist:' + uid + ':' });
  for (const k of r.keys || []) await env.KV.delete(k.name);
}

// Owner-only: counts per school, never Telegram user ids.
export async function waitlistCounts(env) {
  const counts = new Map();
  if (env.DB) {
    try {
      const r = await env.DB.prepare('SELECT university_id, COUNT(*) AS n FROM university_waitlist GROUP BY university_id').all();
      for (const row of r.results || []) counts.set(row.university_id, Number(row.n) || 0);
    } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  }
  const coming = universitiesPublic().filter(u => !u.ready).map(u => ({
    id: u.id, nameEn: u.nameEn, nameKo: u.nameKo, region: u.region, waiting: counts.get(u.id) || 0,
  }));
  const ready = universitiesPublic().filter(u => u.ready).map(u => ({
    id: u.id, nameEn: u.nameEn, nameKo: u.nameKo, region: u.region, waiting: 0, ready: true,
  }));
  return { total: coming.reduce((s, u) => s + u.waiting, 0), schools: coming, ready };
}

export { getUniversity, isUniversityReady, pub };
