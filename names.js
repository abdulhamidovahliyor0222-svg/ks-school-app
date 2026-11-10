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

export function displayName(me, fallback = 'there') {
  if (!me) return fallback;
  return cleanName(me.name) || friendlyPersonName(me.name_en || me.nameEn, me.name_ko || me.nameKo, me.telegram_first_name || me.first_name) || fallback;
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

export function inviteShareText(link) {
  return [
    '🎓 KS School Updates',
    'Your Kyungsung timetable, grades, deadlines and campus news — in English.',
    '',
    '경성대 시간표, 성적, 과제 마감, 캠퍼스 소식을 영어로 한눈에 보세요.',
    '',
    'Made by students, for students. Unofficial — not affiliated with Kyungsung University.',
    '',
    'Join with my link:',
    link,
  ].join('\n');
}

export const BOT_USERNAME = 'kyungsung_updates_ali_bot';
export function inviteLinks(code) {
  const c = String(code || '').replace(/^ref_/i, '');
  const start = `https://t.me/${BOT_USERNAME}?start=ref_${c}`;
  const startapp = `https://t.me/${BOT_USERNAME}?startapp=ref_${c}`;
  return { code: c, start, startapp, link: start };
}

export function parseRefCode(raw) {
  const s = String(raw || '').trim();
  const m = /(?:^|ref_)([abcdefghjkmnpqrstuvwxyz23456789]{8})$/i.exec(s);
  return m ? m[1].toLowerCase() : '';
}
