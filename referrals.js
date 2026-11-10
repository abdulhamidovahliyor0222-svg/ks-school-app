// Invite-friends: opaque referral codes, join/sign-in counts, no personal data of referred users.
import { friendlyPersonName, inviteLadder, inviteLinks, inviteShareText, parseRefCode } from './names.js';
import { qrSvg } from './qr.js';

const ALPH = 'abcdefghjkmnpqrstuvwxyz23456789';

function randCode() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return [...b].map(x => ALPH[x % ALPH.length]).join('');
}

export async function ensureInvite(env, uid) {
  if (!env.DB || !uid) return null;
  const existing = await env.DB.prepare('SELECT code FROM referrals WHERE uid = ?1').bind(String(uid)).first();
  if (existing && existing.code) return existing.code;
  for (let i = 0; i < 8; i++) {
    const code = randCode();
    try {
      await env.DB.prepare('INSERT INTO referrals (code, uid, created_at) VALUES (?1, ?2, ?3)').bind(code, String(uid), Date.now()).run();
      return code;
    } catch (e) {
      const msg = String(e && e.message || e);
      if (/unique|constraint/i.test(msg)) continue;
      throw e;
    }
  }
  throw new Error('could not allocate invite code');
}

export async function inviteCounts(env, code) {
  if (!env.DB || !code) return { joined: 0, signedIn: 0 };
  const r = await env.DB.prepare('SELECT COUNT(*) AS joined, SUM(CASE WHEN signed_in_at IS NOT NULL THEN 1 ELSE 0 END) AS signedIn FROM referral_events WHERE code = ?1').bind(code).first();
  return { joined: Number(r && r.joined) || 0, signedIn: Number(r && r.signedIn) || 0 };
}

export async function inviteSummary(env, uid) {
  const code = await ensureInvite(env, uid);
  const links = inviteLinks(code);
  const counts = await inviteCounts(env, code);
  const ladder = inviteLadder(counts.joined);
  let qr = '';
  try { qr = qrSvg(links.link, { sizePx: 240, color: '#0B0820', bg: '#ffffff', pad: 3 }); } catch { qr = ''; }
  return {
    code,
    link: links.link,
    startapp: links.startapp,
    shareText: inviteShareText(links.link),
    joined: counts.joined,
    signedIn: counts.signedIn,
    ...ladder,
    qr,
  };
}

export async function claimReferral(env, referredUid, raw, { signedIn = false } = {}) {
  const code = parseRefCode(raw);
  if (!env.DB || !referredUid || !code) return { ok: false, error: 'bad_code' };
  const row = await env.DB.prepare('SELECT uid FROM referrals WHERE code = ?1').bind(code).first();
  if (!row) return { ok: false, error: 'unknown' };
  if (String(row.uid) === String(referredUid)) return { ok: false, error: 'self' };
  const now = Date.now();
  const existing = await env.DB.prepare('SELECT code, signed_in_at FROM referral_events WHERE referred_uid = ?1').bind(String(referredUid)).first();
  if (existing) {
    if (signedIn && !existing.signed_in_at) {
      await env.DB.prepare('UPDATE referral_events SET signed_in_at = ?1 WHERE referred_uid = ?2 AND signed_in_at IS NULL').bind(now, String(referredUid)).run();
    }
    return { ok: true, already: true, signedIn: !!(existing.signed_in_at || signedIn) };
  }
  await env.DB.prepare('INSERT INTO referral_events (code, referred_uid, joined_at, signed_in_at) VALUES (?1, ?2, ?3, ?4)').bind(code, String(referredUid), now, signedIn ? now : null).run();
  return { ok: true, joined: true, signedIn: !!signedIn };
}

export async function markReferredSignedIn(env, uid) {
  if (!env.DB || !uid) return;
  await env.DB.prepare('UPDATE referral_events SET signed_in_at = ?1 WHERE referred_uid = ?2 AND signed_in_at IS NULL').bind(Date.now(), String(uid)).run();
}

export function startPayload(text) {
  const t = String(text || '').trim();
  const m = /^\/start(?:@\w+)?(?:\s+|$)(.*)$/i.exec(t);
  return m ? String(m[1] || '').trim() : '';
}

export async function handleBotStart(env, fromId, text) {
  const payload = startPayload(text);
  const code = parseRefCode(payload);
  if (code) return claimReferral(env, fromId, 'ref_' + code);
  return null;
}

export function welcomeHtml(invited) {
  const intro = invited
    ? 'A classmate invited you to <b>KS School Updates</b> — your Kyungsung timetable, grades, deadlines and campus news in English.\n\n친구가 경성대 소식을 영어로 보는 앱으로 초대했습니다.'
    : '🎓 <b>KS School Updates</b>\nYour timetable, grades, e-class deadlines and campus news in English.';
  return intro + '\n\n<i>Unofficial student app, not affiliated with Kyungsung University.</i>';
}

export async function savePortalProfile(us, profile) {
  if (!us || !profile) return null;
  const nameEn = String(profile.nameEn || profile.name_en || '').trim();
  const nameKo = String(profile.nameKo || profile.name_ko || '').trim();
  if (!nameEn && !nameKo) return (await us.get('profile', 'json')) || null;
  const cur = (await us.get('profile', 'json')) || {};
  const next = { nameEn: nameEn || cur.nameEn || '', nameKo: nameKo || cur.nameKo || '', at: new Date().toISOString() };
  next.name = friendlyPersonName(next.nameEn, next.nameKo, '') || '';
  await us.put('profile', JSON.stringify(next));
  return next;
}

export async function readDisplayProfile(us, telegramFirst) {
  const p = (us && await us.get('profile', 'json')) || {};
  const name = friendlyPersonName(p.nameEn, p.nameKo, telegramFirst || '');
  return {
    name: name || telegramFirst || '',
    first_name: name || telegramFirst || '',
    telegram_first_name: telegramFirst || '',
    name_en: p.nameEn || null,
    name_ko: p.nameKo || null,
  };
}
