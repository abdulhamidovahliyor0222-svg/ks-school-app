// Invite-friends: opaque referral codes, join/sign-in counts, no personal data of referred users.
import { friendlyPersonName, inviteLadder, inviteLinks, inviteShareText, parseRefCode } from './names.js';
import { qrSvg } from './qr.js';
import { parsePortalProfile, mergeProfile } from './ks.js';

const ALPH = 'abcdefghjkmnpqrstuvwxyz23456789';

function randCode(len = 6) {
  const b = new Uint8Array(len);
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

export async function inviteSummary(env, uid, { username } = {}) {
  const code = await ensureInvite(env, uid);
  const links = inviteLinks(code, username);
  const counts = await inviteCounts(env, code);
  const ladder = inviteLadder(counts.joined);
  let qr = '';
  try { qr = qrSvg(links.link, { sizePx: 240, color: '#0B0820', bg: '#ffffff', pad: 3 }); } catch { qr = ''; }
  return {
    code,
    link: links.link,
    pretty: links.pretty,
    startapp: links.startapp,
    shareText: inviteShareText(links.link, username),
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
  return startWelcomeCaption(invited);
}

export function startWelcomeCaption(invited) {
  const hello = invited
    ? 'A classmate invited you to <b>Korean Universities</b> — your school life in English, starting with Kyungsung University.'
    : 'Welcome to <b>Korean Universities</b> — your school life in English, starting with Kyungsung University.';
  return [
    hello,
    '',
    '• Timetable and classrooms',
    '• Grades and GPA',
    '• Assignments and deadlines',
    '• Campus notices, in English',
    '',
    'Free, made by an international student. Sign in with your own portal account — your data stays private.',
    '',
    '<i>Unofficial student app, not affiliated with Kyungsung University. More universities coming.</i>',
  ].join('\n');
}

export function movedToNewBotHtml(username) {
  const handle = '@' + String(username || 'korean_universities_bot').replace(/^@/, '');
  return [
    'We moved! This app is now <b>Korean Universities</b>, starting with Kyungsung University.',
    '',
    `Open ${handle} to keep your timetable, grades and notices.`,
    '',
    `경성대 앱이 ${handle} 으로 이전했어요. 새 봇을 열어주세요.`,
  ].join('\n');
}

export async function savePortalProfile(us, profile) {
  if (!us || !profile) return null;
  const nameEn = String(profile.nameEn || profile.name_en || '').trim();
  const nameKo = String(profile.nameKo || profile.name_ko || '').trim();
  if (!nameEn && !nameKo) return (await us.get('profile', 'json')) || null;
  const cur = (await us.get('profile', 'json')) || {};
  const next = { nameEn: nameEn || cur.nameEn || '', nameKo: nameKo || cur.nameKo || '', at: new Date().toISOString() };
  next.name = friendlyPersonName(next.nameEn, next.nameKo, '') || '';
  if (profile.source || cur.source) next.source = profile.source || cur.source;
  await us.put('profile', JSON.stringify(next));
  return next;
}

export async function backfillPortalProfile(us) {
  if (!us) return null;
  const cur = (await us.get('profile', 'json')) || {};
  if (cur.nameEn || cur.nameKo || cur.name) return cur;
  const debug = await us.get('debug:portal', 'json');
  const shapes = debug && debug.shapes;
  if (!shapes || typeof shapes !== 'object') return cur;
  let profile = { nameEn: '', nameKo: '' };
  let source = '';
  for (const page of ['attendance', 'grades', 'timetable', 'menu', 'notices']) {
    const rec = shapes[page];
    const raw = typeof rec === 'string' ? rec : rec && rec.raw;
    if (typeof raw !== 'string' || raw.length < 40) continue;
    const parsed = parsePortalProfile(raw);
    const before = profile.nameEn || profile.nameKo;
    profile = mergeProfile(profile, parsed);
    if (!before && (parsed.nameEn || parsed.nameKo)) source = page;
    if (profile.nameEn && profile.nameKo) break;
  }
  if (profile.nameEn || profile.nameKo) return savePortalProfile(us, { ...profile, source: source || 'debug' });
  return cur;
}

export async function readDisplayProfile(us, telegramFirst) {
  let p = (us && await us.get('profile', 'json')) || {};
  if (!(p.nameEn || p.nameKo || p.name)) p = (await backfillPortalProfile(us)) || p;
  const name = friendlyPersonName(p.nameEn, p.nameKo, '') || String(p.name || '').trim();
  // first_name is the greeting name only. Never fill it with the Telegram first name.
  return {
    name: name || '',
    first_name: name || '',
    telegram_first_name: telegramFirst || '',
    name_en: p.nameEn || null,
    name_ko: p.nameKo || null,
    source: p.source || null,
  };
}
