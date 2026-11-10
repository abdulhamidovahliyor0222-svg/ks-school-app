// Portal / greeting name helpers and room labels. ESM for the Worker and tests.
const KR_SURNAMES = new Set(['kim','lee','park','choi','jung','jeong','kang','cho','jo','yoon','yun','jang','lim','im','han','oh','seo','shin','kwon','hwang','ahn','an','song','hong','yu','yoo','ko','go','moon','mun','son','yang','bae','baek','nam','ha','kwak','jeon','chun','ryu','no','noh','huh','heo']);

const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
const isHangul = s => /[\uac00-\ud7a3]/.test(s || '');
const isLatin = s => /[A-Za-z]/.test(s || '') && !isHangul(s);
const cleanName = s => String(s || '').replace(/\s+/g, ' ').replace(/[<>]/g, '').trim();

export function friendlyPersonName(nameEn, nameKo, fallback = '') {
  const en = cleanName(nameEn);
  const ko = cleanName(nameKo);
  if (en && isLatin(en)) {
    const tokens = en.split(' ').filter(Boolean);
    if (tokens.length === 1) return titleCase(tokens[0]);
    const low = tokens.map(t => t.toLowerCase().replace(/[^a-z]/g, ''));
    const firstIsKr = KR_SURNAMES.has(low[0]);
    const lastIsKr = KR_SURNAMES.has(low[low.length - 1]);
    if (firstIsKr && !lastIsKr) return titleCase(tokens[1] || tokens[0]); // PARK MINJUN
    if (lastIsKr && !firstIsKr) return titleCase(tokens[0]); // MINJUN PARK
    const allCaps = tokens.every(t => t === t.toUpperCase());
    if (allCaps) return titleCase(tokens[tokens.length - 1]); // FAMILY GIVEN (Korean portal order)
    return titleCase(tokens[0]); // Western First Last
  }
  if (ko && isHangul(ko)) return ko;
  const fb = cleanName(fallback);
  return fb || '';
}

export function displayName(me, fallback = 'Student') {
  if (!me) return fallback || 'Student';
  const portal = cleanName(me.name) || friendlyPersonName(me.name_en || me.nameEn, me.name_ko || me.nameKo, '');
  // Never greet with the Telegram first name, even if no portal name is on file.
  if (portal) return portal;
  return fallback || 'Student';
}

export function formatRoom(raw) {
  const s = cleanName(raw);
  if (!s) return '';
  let m = /^(?:bldg\.?|bld\.?|building)\s*([0-9A-Za-z]+)\s*[#]?\s*(\d+[A-Za-z]?)$/i.exec(s.replace(/\s+/g, ' ').replace(/\s*#\s*/, ' #'));
  if (!m) {
    const loose = /(?:bldg\.?|bld\.?|building)\s*([0-9A-Za-z]+).*?[#]?\s*(\d+[A-Za-z]?)\s*$/i.exec(s);
    if (loose) m = loose;
  }
  if (m) return `Bldg ${m[1]} · Room ${m[2]}`;
  const kor = /^(.+?관)\s*(\S+호)$/.exec(s);
  if (kor) return `${kor[1]} · ${kor[2]}`;
  const hyphen = /^(\d{1,3})-(\d{2,4}[A-Za-z]?)$/.exec(s);
  if (hyphen) return `Bldg ${hyphen[1]} · Room ${hyphen[2]}`;
  if (/^room\s+/i.test(s)) return s.replace(/^room\s+/i, 'Room ');
  return s;
}

export function roomLine(raw) {
  const f = formatRoom(raw);
  return f || 'Room TBA';
}

export const INVITE_MILESTONES = [
  { at: 1, id: 'starter', label: 'Campus starter', blurb: 'Your first classmate joined.' },
  { at: 3, id: 'connector', label: 'Connector', blurb: 'Three friends are in.' },
  { at: 5, id: 'ambassador', label: 'Ambassador', blurb: 'A whole study group.' },
  { at: 10, id: 'captain', label: 'Captain', blurb: 'You are spreading the word on campus.' },
  { at: 20, id: 'legend', label: 'Campus legend', blurb: 'Twenty classmates joined through you.' },
];

export function inviteLadder(joined) {
  const n = Math.max(0, Number(joined) || 0);
  const earned = INVITE_MILESTONES.filter(m => n >= m.at);
  const next = INVITE_MILESTONES.find(m => n < m.at) || null;
  const current = earned[earned.length - 1] || null;
  return {
    joined: n,
    badge: current ? current.label : null,
    badgeId: current ? current.id : null,
    next: next ? { at: next.at, label: next.label, left: next.at - n, blurb: next.blurb } : null,
    earned: earned.map(m => ({ at: m.at, id: m.id, label: m.label })),
  };
}

export const BOT_USERNAME = 'korean_universities_bot'; // fallback only; live Worker uses BOT_USERNAME or getMe
export const BOT_USERNAME_OLD = 'kyungsung_updates_ali_bot';
export const APP_NAME = 'Korean Universities';
export const APP_SCHOOL = 'Kyungsung University';
export const REF_ALPH = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o, 1/l/i

export function prettyInviteLink(link) {
  return String(link || '').replace(/^https:\/\//i, '');
}

export function inviteShareText(link, username) {
  const href = prettyInviteLink(link || (username ? inviteLinks('', username).link : ''));
  // Link last, no https:// — reads as a classmate tip, not a raw tracking URL.
  return [
    "Hey! I'm using Korean Universities, a free Telegram app for international students in Korea. It shows your timetable, grades/GPA and school notices in English, starting with Kyungsung University.",
    '',
    '경성대 시간표·성적·공지를 영어로 볼 수 있어요. 국제학생이 만든 무료 앱이에요.',
    '',
    'Unofficial — not affiliated with Kyungsung University. More universities coming.',
    '',
    'Try it:',
    href,
  ].join('\n');
}

export function inviteLinks(code, username = BOT_USERNAME) {
  const c = String(code || '').replace(/^ref_/i, '');
  const user = String(username || BOT_USERNAME).replace(/^@/, '');
  // New links omit the ref_ prefix. parseRefCode still accepts ref_ and 8-char legacy codes.
  const start = `https://t.me/${user}?start=${c}`;
  const startapp = `https://t.me/${user}?startapp=${c}`;
  return { code: c, start, startapp, link: start, pretty: prettyInviteLink(start) };
}

export function parseRefCode(raw) {
  let s = String(raw || '').trim();
  try {
    if (/^https?:\/\//i.test(s) || /^t\.me\//i.test(s)) {
      const u = new URL(/^t\.me\//i.test(s) ? 'https://' + s : s);
      s = u.searchParams.get('start') || u.searchParams.get('startapp') || s;
    }
  } catch {}
  const m = /(?:^|ref_)([abcdefghjkmnpqrstuvwxyz23456789]{5,8})$/i.exec(s);
  return m ? m[1].toLowerCase() : '';
}
