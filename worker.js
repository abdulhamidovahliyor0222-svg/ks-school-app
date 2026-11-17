import { translateItems, trHashes } from './tr.js';
import { captureError, captureMessage, setSentryDsn, flushSentry } from './sentry.js';
// ks-school-app (multi-user): Telegram Mini App + API for Kyungsung University students. Unofficial; not affiliated with the university.
// Every student signs in with their OWN portal account. All private data is keyed by the Telegram user id verified from initData.
import { portalLogout, portalLogin, scrapePortalJar, eclassStart, eclassSubmitOtp, canvasCourses, canvasAssignments, canvasInstructors, canvasSyllabusEmails, canvasAnnouncements, canvasFiles, canvasCourse, weeklyModules, lmsHop, canvasAlive, Jar, LoginFailed, req as ksReq, portalReason, portalReasonCode } from './ks.js';
import './public/faculty.js'; // name folding / Hangul romanization only (the public directory data is loaded by the client)
import { UserStore, validUid, touchUser, getUser, uidForSid, bindSid, unbindSid, listUsers, listFlowUsers, listInactiveUsers, getGuard, setGuard, enqueueAll, takeOutbox, dropOutbox, purgeExpired, purgeTrHashes, takePortalSlot } from './store.js';
import { ensureInvite, inviteSummary, claimReferral, markReferredSignedIn, handleBotStart, welcomeHtml, startWelcomeCaption, movedToNewBotHtml, startPayload, savePortalProfile, readDisplayProfile } from './referrals.js';
import { BOT_USERNAME as FALLBACK_BOT_USERNAME, BOT_USERNAME_OLD, inviteLinks, inviteShareText, parseRefCode, prettyInviteLink } from './names.js';
import { t, i18n, telegramLang, detectLang, LANGS } from './i18n.js';
import { recordCounts, readCounts, metricAllowed } from './metrics.js';
import { userUniversity, userLang, setUserLang, setUserUniversity, addWaitlist, userWaitlist, wipeWaitlist, waitlistCounts, isUniversityReady, catalog, langFromRow, universityFromRow } from './waitlist.js';
import { ensureStickerSet, sendFlowSticker, STICKER_SET_URL } from './stickers.js';

const TABS = ['news', 'scholar', 'jobs', 'eclass', 'portal'];
const PUBLIC_TABS = ['news', 'scholar', 'jobs'], PRIVATE_TABS = ['eclass', 'portal'];
export const CONSENT_VERSION = '2026-11-17';
const DEFAULT_STATE = { paused: false, alerts: { news: true, scholar: true, jobs: true, eclass: true, portal: true }, mode: 'on-demand', tz: 'Asia/Seoul', privateSync: { status: 'idle', lastSynced: null, requestedAt: null, message: '', lastRunAt: null, portal: null, eclass: null, nextAllowedAt: null } };
const CAP = 300;
const TAB_META = { news: ['📢', 'News'], scholar: ['🎓', 'Scholarships'], jobs: ['💼', 'Jobs'], eclass: ['📚', 'E-class'], portal: ['🏫', 'Portal'] };
const PRIVATE_TYPES = ['notice', 'assignment', 'grade', 'announcement', 'timetable', 'attendance', 'instructor'];
const DEFAULT_ORIGIN = 'https://ks-school-app.allen-ali.workers.dev';

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
async function staticAsset(req, env) {
  const res = await env.ASSETS.fetch(req);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const html = ct.includes('text/html') || new URL(req.url).pathname === '/';
  const h = new Headers(res.headers);
  h.set('Cache-Control', html ? 'no-store, no-cache, must-revalidate, max-age=0' : 'public, max-age=0, must-revalidate');
  if (html) h.set('Pragma', 'no-cache');
  if (!html) return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  let body = await res.text();
  try {
    const user = await resolveBotUsername(env);
    const tag = `<meta name="ks-bot" content="${user}"><script>window.__KS_BOT_USERNAME=${JSON.stringify(user)};</script>`;
    body = body.includes('</head>') ? body.replace('</head>', tag + '</head>') : tag + body;
  } catch {}
  return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
}
const enc = new TextEncoder();
// Every outbound request is bounded. A hung portal, board or Telegram call must never hold a Worker open
// until the platform kills it (the student sees a frozen screen or a 500).
const FETCH_TIMEOUT_MS = 15000;
function fetchT(url, opts = {}, ms = FETCH_TIMEOUT_MS) {
  const init = { ...opts };
  if (!init.signal) { try { init.signal = AbortSignal.timeout(ms); } catch { } }
  return fetch(url, init);
}
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}
function bearer(req, token) { const h = req.headers.get('authorization') || ''; return !!token && h.startsWith('Bearer ') && safeEq(h.slice(7), token); }
// Operator-only routes use their own credential: PUSH_TOKEN is shared with the push automation, so it must never
// grant bot reconfiguration or a lockout reset. With ADMIN_TOKEN unset these routes fail closed (403).
const operatorDenied = (req, env) => !env.ADMIN_TOKEN ? json({ error: 'unauthorized' }, 403) : (bearer(req, env.ADMIN_TOKEN) ? null : json({ error: 'unauthorized' }, 401));

// ---------- Telegram identity ----------
export async function verifyInitData(initData, botToken, maxAgeSec = 86400, now = Date.now()) {
  if (!initData || !botToken) return { ok: false, why: 'not configured' };
  const p = new URLSearchParams(initData);
  const hash = p.get('hash'); if (!hash) return { ok: false, why: 'no hash' };
  p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + '=' + v).join('\n');
  const secret = await hmac('WebAppData', botToken);
  if (!safeEq(hex(await hmac(secret, dcs)), hash)) return { ok: false, why: 'bad signature' };
  const age = now / 1000 - Number(p.get('auth_date') || 0);
  if (!(age < maxAgeSec)) return { ok: false, why: 'expired' };
  let user; try { user = JSON.parse(p.get('user') || '{}'); } catch { return { ok: false, why: 'bad user' }; }
  if (!validUid(user.id)) return { ok: false, why: 'bad user' };
  return { ok: true, user };
}

// Accept initData signed by the current bot, or (during the move) the previous bot.
export async function verifyInitDataEnv(initData, env, maxAgeSec = 86400, now = Date.now()) {
  const tokens = [];
  if (env && env.BOT_TOKEN) tokens.push(['new', env.BOT_TOKEN]);
  if (env && env.BOT_TOKEN_OLD && env.BOT_TOKEN_OLD !== env.BOT_TOKEN) tokens.push(['old', env.BOT_TOKEN_OLD]);
  if (!tokens.length) return { ok: false, why: 'not configured' };
  let last = { ok: false, why: 'not configured' };
  for (const [bot, tok] of tokens) {
    const v = await verifyInitData(initData, tok, maxAgeSec, now);
    if (v.ok) return { ...v, bot };
    last = v;
  }
  return last;
}

async function markNewBotStarted(us) {
  if (!us) return;
  if (await us.get('bot:new_started')) return;
  await us.put('bot:new_started', new Date().toISOString());
}

// ---------- app session (per user) ----------
const SESSION_SHORT = 12 * 3600 * 1000, SESSION_LONG = 30 * 864e5;
// Every purpose has its own secret. A missing secret fails closed: there is no BOT_TOKEN-derived fallback.
const secret = (env, name) => { const v = env[name]; if (!v || String(v).length < 16) throw Object.assign(new Error(name + ' is not configured'), { config: name }); return String(v); };
const secretsReady = env => ['SESSION_SECRET', 'SID_HASH_KEY', 'PW_FP_KEY', 'CRED_KEY'].every(k => env[k]);
async function sessionKey(env) { return secret(env, 'SESSION_SECRET'); }
export async function issueSession(env, us, uid, keep, now = Date.now()) {
  const epoch = (await us.get('auth:epoch')) || '0'; const exp = now + (keep ? SESSION_LONG : SESSION_SHORT);
  const body = `v1.${uid}.${exp}.${epoch}`; return { token: body + '.' + hex(await hmac(await sessionKey(env), body)), exp };
}
export async function checkSession(env, us, token, uid, now = Date.now()) {
  const m = /^v1\.(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(token || '')); if (!m) return { ok: false, why: 'no session' };
  const body = `v1.${m[1]}.${m[2]}.${m[3]}`;
  if (!safeEq(hex(await hmac(await sessionKey(env), body)), m[4])) return { ok: false, why: 'bad session' };
  if (String(m[1]) !== String(uid)) return { ok: false, why: 'bad session' };
  if (+m[2] < now) return { ok: false, why: 'session expired' };
  if (m[3] !== ((await us.get('auth:epoch')) || '0')) return { ok: false, why: 'signed out' };
  return { ok: true, exp: +m[2] };
}
export const APPLOCK_MAX_FAILS = 5;
export function isValidApplockPin(pin) { return /^\d{4}$/.test(String(pin || '')); }
export function publicApplock(row) {
  if (!row || !row.hash) return { enabled: false, bio: false, remaining: APPLOCK_MAX_FAILS };
  return { enabled: true, bio: !!row.bio, remaining: Math.max(0, APPLOCK_MAX_FAILS - (row.fails || 0)) };
}
function randomSaltHex() { const b = new Uint8Array(16); crypto.getRandomValues(b); return hex(b); }
export async function hashApplockPin(env, uid, salt, pin) {
  return hex(await hmac(await sessionKey(env), 'applock:v1:' + uid + ':' + salt + ':' + String(pin)));
}
// A wrong PIN costs an attempt on every route that checks one. Counting only in unlock let a guessed PIN be
// tried without limit through set/disable, which locks the app the same way.
async function applockWrong(env, us, cur) {
  const fails = (cur.fails || 0) + 1;
  if (fails >= APPLOCK_MAX_FAILS) {
    await us.delete('applock');
    await us.put('auth:epoch', String(Date.now()));
    return { status: 403, body: { ok: false, error: 'applock_locked', requireLogin: true } };
  }
  await us.put('applock', JSON.stringify({ ...cur, fails, lastFailAt: new Date().toISOString() }));
  return { status: 401, body: { ok: false, error: 'wrong', remaining: APPLOCK_MAX_FAILS - fails } };
}
export async function handleApplockSet(env, us, uid, body = {}) {
  const pin = String(body.pin || '');
  if (!isValidApplockPin(pin)) return { status: 400, body: { ok: false, error: 'invalid' } };
  const cur = await us.get('applock', 'json');
  if (cur && cur.hash) {
    const current = String(body.current || body.old || '');
    if (!isValidApplockPin(current)) return { status: 401, body: { ok: false, error: 'wrong', remaining: Math.max(0, APPLOCK_MAX_FAILS - (cur.fails || 0)) } }; // nothing was guessed
    if (!safeEq(cur.hash, await hashApplockPin(env, uid, cur.salt, current))) return await applockWrong(env, us, cur);
  }
  const salt = randomSaltHex();
  const hash = await hashApplockPin(env, uid, salt, pin);
  const row = { v: 1, salt, hash, bio: !!(body.bio || (cur && cur.bio)), fails: 0, at: new Date().toISOString() };
  await us.put('applock', JSON.stringify(row));
  return { status: 200, body: { ok: true, ...publicApplock(row) } };
}
export async function handleApplockDisable(env, us, uid, body = {}) {
  const cur = await us.get('applock', 'json');
  if (!cur || !cur.hash) return { status: 200, body: { ok: true, enabled: false, bio: false, remaining: APPLOCK_MAX_FAILS } };
  const pin = String(body.pin || body.current || '');
  if (!isValidApplockPin(pin)) return { status: 401, body: { ok: false, error: 'wrong', remaining: Math.max(0, APPLOCK_MAX_FAILS - (cur.fails || 0)) } }; // nothing was guessed
  if (!safeEq(cur.hash, await hashApplockPin(env, uid, cur.salt, pin))) return await applockWrong(env, us, cur);
  await us.delete('applock');
  return { status: 200, body: { ok: true, enabled: false, bio: false, remaining: APPLOCK_MAX_FAILS } };
}
export async function handleApplockUnlock(env, us, uid, body = {}) {
  const cur = await us.get('applock', 'json');
  if (!cur || !cur.hash) return { status: 200, body: { ok: true, enabled: false, bio: false, remaining: APPLOCK_MAX_FAILS } };
  const pin = String(body.pin || '');
  if (!isValidApplockPin(pin) || !safeEq(cur.hash, await hashApplockPin(env, uid, cur.salt, pin))) {
    if (!isValidApplockPin(pin)) return { status: 401, body: { ok: false, error: 'wrong', remaining: Math.max(0, APPLOCK_MAX_FAILS - (cur.fails || 0)) } };
    return await applockWrong(env, us, cur);
  }
  const next = { ...cur, fails: 0 };
  if (typeof body.bio === 'boolean') next.bio = body.bio;
  await us.put('applock', JSON.stringify(next));
  return { status: 200, body: { ok: true, ...publicApplock(next) } };
}
export async function handleApplockBio(env, us, body = {}) {
  const cur = await us.get('applock', 'json');
  if (!cur || !cur.hash) return { status: 400, body: { ok: false, error: 'not_enabled' } };
  const next = { ...cur, bio: !!body.bio };
  await us.put('applock', JSON.stringify(next));
  return { status: 200, body: { ok: true, ...publicApplock(next) } };
}
const sidHash = async (env, id) => hex(await hmac(secret(env, 'SID_HASH_KEY'), 'sid:v1:' + String(id).trim().toLowerCase()));
const pwFingerprint = async (env, uid, pw) => hex(await hmac(secret(env, 'PW_FP_KEY'), 'pw:v1:' + uid + ':' + pw)).slice(0, 32);
const maskId = id => { id = String(id || ''); return id.length <= 4 ? '••••' : id.slice(0, 2) + '•'.repeat(Math.max(3, id.length - 5)) + id.slice(-3); };

// ---------- state ----------
async function getState(us) { const s = await us.get('state', 'json'); return fixStale({ ...DEFAULT_STATE, ...(s || {}), alerts: { ...DEFAULT_STATE.alerts, ...((s || {}).alerts || {}) }, privateSync: { ...DEFAULT_STATE.privateSync, ...((s || {}).privateSync || {}) } }); }
const ECLASS_STALE_MS = 10 * 60e3;
export function fixStale(st) { const ps = st.privateSync; if (ps.status === 'error' && ps.message === 'Portal sync failed' && ps.portal && ps.portal.error) ps.message = portalReason(ps.portal.error); if (['running', 'requested'].includes(ps.status) && Date.now() - Date.parse(ps.lastRunAt || ps.requestedAt || 0) > 3 * 60 * 1000) { ps.status = 'error'; ps.message = 'Last sync was interrupted. Tap sync to retry.'; } if (ps.status === 'eclass_loading' && Date.now() - Date.parse(ps.updatedAt || ps.lastRunAt || 0) > ECLASS_STALE_MS) { ps.status = 'error'; ps.message = 'E-class loading was interrupted. Tap sync to retry.'; } if (ps.status === 'otp_needed' && Date.now() > Date.parse(ps.otpExpiresAt || ps.lastRunAt || 0) + (ps.otpExpiresAt ? 0 : 600e3)) { ps.status = 'otp_expired'; ps.message = 'The e-class code request expired. Tap to request a new code.'; } return st; }
const putState = (us, s) => us.put('state', JSON.stringify(s));
// Serialize read-modify-write state patches per user. Sync, OTP and disconnect can overlap, and a lost
// update would silently drop the OTP expiry or the last-synced time.
const stateQueues = new Map();
async function setSync(us, patch) {
  // Handled sync failures never throw, so report them here. Wrong-password stops are expected user errors: skip them.
  if (patch && patch.status === 'error' && patch.message && !/password|locked|rejected/i.test(String(patch.message))) {
    try { captureMessage('sync error: ' + String(patch.message), 'warning', { where: 'sync' }); } catch {}
  }
  const k = String(us.uid || '');
  const prev = stateQueues.get(k) || Promise.resolve();
  const run = prev.catch(() => { }).then(async () => {
    const st = await getState(us); st.privateSync = { ...st.privateSync, ...patch, updatedAt: new Date().toISOString() };
    await putState(us, st); return st;
  });
  stateQueues.set(k, run);
  try { return await run; } finally { if (stateQueues.get(k) === run) stateQueues.delete(k); }
}
// Shared public-board bookkeeping lives under its own key so it can never collide with a user's private `state` row.
const BOARD_KEY = 'board';
async function getBoard(env) { return (await env.KV.get(BOARD_KEY, 'json')) || {}; }
const putBoard = (env, b) => env.KV.put(BOARD_KEY, JSON.stringify(b));
const storeFor = (env, us, tab) => PRIVATE_TABS.includes(tab) ? us : env.KV;
async function getItems(store, tab) { return (await store.get('items:' + tab, 'json')) || []; }

// ---------- professor emails (per-student sync + shared staff-only directory) ----------
const TWO_CHAR_SURNAMES = new Set(['남궁', '황보', '제갈', '선우', '독고', '사공', '서문']);
const SURNAME_VARIANTS = {
  park: 'park', bak: 'park', pak: 'park', pack: 'park',
  lee: 'lee', yi: 'lee', rhee: 'lee', li: 'lee', ree: 'lee',
  choi: 'choi', choe: 'choi', chwe: 'choi', choy: 'choi',
  kim: 'kim', gim: 'kim', kimm: 'kim',
  jung: 'jung', jeong: 'jung', chung: 'jung', joung: 'jung', cheong: 'jung',
  kang: 'kang', gang: 'kang',
  cho: 'cho', jo: 'cho', joh: 'cho', choh: 'cho',
  yoon: 'yoon', yun: 'yoon', youn: 'yoon',
  jang: 'jang', chang: 'jang',
  lim: 'lim', im: 'lim', rim: 'lim',
  shin: 'shin', sin: 'shin',
  kwon: 'kwon', gwon: 'kwon',
  hwang: 'hwang', whang: 'hwang',
  ahn: 'ahn', an: 'ahn',
  oh: 'oh', o: 'oh',
  seo: 'seo', suh: 'seo',
  han: 'han', song: 'song', hong: 'hong',
  yu: 'yu', yoo: 'yu', you: 'yu',
  moon: 'moon', mun: 'moon',
  son: 'son', sohn: 'son',
  bae: 'bae', nam: 'nam', ha: 'ha',
  kwak: 'kwak', gwak: 'kwak',
  jeon: 'jeon', chun: 'jeon', joen: 'jeon',
  noh: 'noh', no: 'noh', heo: 'heo', huh: 'heo',
  ko: 'ko', go: 'ko',
};
const CANON_SURNAMES = new Set(Object.values(SURNAME_VARIANTS));
const canonSurname = tok => SURNAME_VARIANTS[String(tok || '').toLowerCase().replace(/[^a-z]/g, '')] || String(tok || '').toLowerCase().replace(/[^a-z]/g, '');
function profNameParts(name) {
  const F = globalThis.KSFaculty || {};
  const raw = String(name || '').trim();
  const stripped = F.stripTitle ? F.stripTitle(raw) : raw;
  const ko = (stripped.match(/[\uac00-\ud7a3]+/g) || []).join('');
  if (ko) {
    const chars = [...ko];
    const two = chars.length >= 3 && TWO_CHAR_SURNAMES.has(chars.slice(0, 2).join(''));
    const cut = two ? 2 : 1;
    const roman = s => (F.romanizeKo ? F.romanizeKo(s) : s).toLowerCase().replace(/[^a-z]/g, '');
    const surname = canonSurname(roman(chars.slice(0, cut).join('')));
    const given = roman(chars.slice(cut).join(''));
    return { surname, given, tokens: [surname, given].filter(Boolean) };
  }
  const toks = stripped.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(canonSurname);
  if (!toks.length) return { surname: '', given: '', tokens: [] };
  const known = toks.find(t => CANON_SURNAMES.has(t));
  const surname = known || (toks.length >= 2 ? toks[toks.length - 1] : '');
  const gi = surname ? toks.indexOf(surname) : -1;
  const given = (gi >= 0 ? toks.filter((_, i) => i !== gi) : toks).join('');
  return { surname, given, tokens: [surname, given].filter(Boolean) };
}
function profNameKey(name) {
  const p = profNameParts(name);
  if (!p.tokens.length) return '';
  return 'en:' + [...new Set(p.tokens)].sort().join('|');
}
function sameProfName(a, b) {
  const F = globalThis.KSFaculty;
  if (F && F.sameProfessorName) { try { if (F.sameProfessorName(a, b)) return true; } catch { } }
  const ka = profNameKey(a), kb = profNameKey(b);
  return !!ka && ka === kb;
}
const isStaffDomain = email => /@(?:[a-z0-9-]+\.)*(?:ks|kyungsung)\.ac\.kr$/i.test(String(email || ''));
// Hand-saved Contacts addresses never reach the shared table; only the university domain or a syllabus-published address do.
const staffEmailAllowed = (email, source) => source === 'syllabus' || isStaffDomain(email);
function emailNameMatch(name, email, context) {
  const { surname, given } = profNameParts(name);
  if (!surname && !given) return false;
  const local = String(email || '').split('@')[0].toLowerCase();
  const compact = local.replace(/[^a-z0-9]/g, '');
  const ctx = String(context || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const ls = !!surname && compact.includes(surname), lg = !!given && compact.includes(given);
  const cs = !!surname && ctx.includes(surname), cg = !!given && ctx.includes(given);
  if (surname && given) {
    // At least one name token must be in the address itself; otherwise a neighbouring professor's name in the
    // 80-char context window could claim a colleague's address.
    if (ls && (lg || (cs && cg))) return true;
    if (lg && cs && cg) return true;
    const gi = given[0];
    return !!gi && ls && (compact.startsWith(surname + gi) || compact.startsWith(gi + surname));
  }
  return ls || lg;
}
function pickBestEmail(hits, name) {
  return hits.slice().sort((a, b) =>
    (isStaffDomain(b.email) ? 1 : 0) - (isStaffDomain(a.email) ? 1 : 0) ||
    (emailNameMatch(name, b.email, b.context) ? 1 : 0) - (emailNameMatch(name, a.email, a.context) ? 1 : 0)
  )[0];
}
// One instructor with one syllabus address is unambiguous. Otherwise the name must back the address (local part or nearby text).
function attachSyllabusEmails(instructors, emails) {
  const list = Array.isArray(emails) ? emails : [];
  if (!instructors.length) return;
  if (instructors.length === 1 && list.length === 1) {
    const it = instructors[0];
    if (!it.email) { it.email = list[0].email; it.emailSource = 'syllabus'; }
    else it.emailSource = 'eclass-profile';
    return;
  }
  for (const it of instructors) {
    if (it.email) { it.emailSource = 'eclass-profile'; continue; }
    const name = it.professor || it.title || '';
    const hits = list.filter(e => emailNameMatch(name, e.email, e.context));
    if (!hits.length) continue;
    const best = pickBestEmail(hits, name);
    it.email = best.email; it.emailSource = 'syllabus';
  }
}
async function saveProfEmail(env, universityId, name, email, source) {
  if (!env || !env.DB || !universityId || !email) return;
  const key = profNameKey(name); if (!key) return;
  const now = Date.now();
  try {
    await env.DB.prepare('INSERT INTO prof_emails (university_id, name_key, email, source, first_seen, last_seen, seen_count) VALUES (?1, ?2, ?3, ?4, ?5, ?5, 1) ON CONFLICT(university_id, name_key, email) DO UPDATE SET last_seen = ?5, seen_count = prof_emails.seen_count + 1, source = excluded.source')
      .bind(String(universityId), key, String(email).toLowerCase(), String(source || ''), now).run();
  } catch (e) { if (!/no such table|no such column/i.test(String(e && e.message))) throw e; } // migration not applied yet: no directory, no crash
}
// One D1 round trip returns the student's university/language plus every matching directory address.
async function lookupProfEmails(env, uid, names) {
  const out = { emails: new Map(), universityId: '', lang: '' };
  if (!env || !env.DB || !uid) return out;
  const keys = [...new Set((names || []).map(profNameKey).filter(Boolean))].slice(0, 60);
  if (!keys.length) return out;
  try {
    const ph = keys.map((_, i) => '?' + (i + 2)).join(',');
    const r = await env.DB.prepare(`SELECT 'u' AS kind, university_id AS uni, lang AS lang, '' AS name_key, '' AS email, 0 AS last_seen, 0 AS seen_count FROM users WHERE uid = ?1
      UNION ALL
      SELECT 'p', university_id, '', name_key, email, last_seen, seen_count FROM prof_emails
      WHERE university_id = (SELECT university_id FROM users WHERE uid = ?1) AND name_key IN (${ph})`).bind(String(uid), ...keys).all();
    const best = new Map();
    for (const row of (r && r.results) || []) {
      if (row.kind === 'u') { out.universityId = row.uni || ''; out.lang = row.lang || ''; continue; }
      const score = (Number(row.seen_count) || 0) * 1e13 + (Number(row.last_seen) || 0);
      const prev = best.get(row.name_key);
      if (!prev || score > prev.score) best.set(row.name_key, { score, email: row.email });
    }
    for (const [k, v] of best) if (v.email) out.emails.set(k, v.email);
  } catch (e) { if (!/no such table|no such column/i.test(String(e && e.message))) throw e; }
  return out;
}
function professorNameOf(it) {
  if (!it) return '';
  if (it.type === 'instructor') return it.professor || it.title || '';
  if (it.type === 'timetable') return it.professor || '';
  return '';
}
// Fills missing professor addresses from the shared directory (one batched query for the whole feed).
async function annotateDirectoryEmails(env, uid, items) {
  const out = { lang: '' };
  if (!items || !items.length) return out;
  const names = items.filter(i => !i.email && professorNameOf(i)).map(professorNameOf);
  if (!names.length) return out;
  const dir = await lookupProfEmails(env, uid, names);
  out.lang = dir.lang;
  if (!dir.emails.size) return out;
  for (const it of items) {
    if (it.email) continue;
    const name = professorNameOf(it); if (!name) continue;
    const email = dir.emails.get(profNameKey(name));
    if (email) { it.email = email; it.emailSource = 'directory'; }
  }
  return out;
}
async function attachAnnouncementEmails(env, us, uid, announcements) {
  const byCourse = new Map();
  for (const a of announcements || []) {
    const list = Array.isArray(a.emails) ? a.emails : [];
    if (!list.length) continue;
    const k = a.course || '';
    if (!byCourse.has(k)) byCourse.set(k, []);
    byCourse.get(k).push(...list);
  }
  if (!byCourse.size) return;
  const row = await getUser(env, uid); const uni = row && row.university_id ? String(row.university_id) : '';
  const cur = await getItems(us, 'eclass');
  let changed = false;
  for (const it of cur) {
    if (it.type !== 'instructor') continue;
    const cands = [...(byCourse.get(it.course) || []), ...(byCourse.get('') || [])];
    if (!cands.length) continue;
    const name = it.professor || it.title || '';
    const hits = cands.filter(e => emailNameMatch(name, e.email, e.context));
    if (!hits.length) continue;
    const best = pickBestEmail(hits, name);
    if (!it.email) { it.email = best.email; it.emailSource = 'announcement'; changed = true; }
    if (uni && staffEmailAllowed(it.email, it.emailSource || 'announcement')) await saveProfEmail(env, uni, name, it.email, it.emailSource || 'announcement');
  }
  if (changed) await us.put('items:eclass', JSON.stringify(cur));
}

const clean = (v, n = 300) => (v == null ? '' : String(v)).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const cleanUrl = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
export function normalize(raw, privateSrc) {
  const tab = privateSrc ? raw.source : raw.tab;
  if (!TABS.includes(tab)) return null;
  if (privateSrc && !PRIVATE_TABS.includes(tab)) return null;
  if (!privateSrc && !PUBLIC_TABS.includes(tab)) return null; // public pushes can never write into a student's private tabs
  const type = privateSrc ? (PRIVATE_TYPES.includes(raw.type) ? raw.type : 'notice') : 'notice';
  const title = clean(raw.title); if (!title) return null;
  const it = { tab, type, title, label: clean(raw.label, 60), course: clean(raw.course, 120), date: clean(raw.date, 40), due: clean(raw.due, 40), url: cleanUrl(raw.url), ts: Date.now() };
  if (privateSrc) for (const k of ['score', 'status', 'day', 'start', 'end', 'room', 'desc', 'professor', 'credits', 'email', 'emailSource', 'category']) if (raw[k] != null && raw[k] !== '') it[k] = clean(raw[k], k === 'desc' ? 1000 : 80);
  if (!it.desc) { const body = clean(raw.desc || raw.body || raw.content || '', privateSrc ? 1000 : 4000); if (body) it.desc = body; }
  it.id = clean(raw.id, 120) || [tab, type, it.course, it.title, it.date, it.due].join('|').slice(0, 300);
  return it;
}
// public items -> shared KV; private items -> this user's store only
async function ingest(env, us, list, privateSrc, trBudget = 80) {
  const byTab = {}; const added = [];
  for (const raw of list.slice(0, 200)) { const it = normalize(raw || {}, privateSrc); if (it) (byTab[it.tab] = byTab[it.tab] || []).push(it); }
  const budget = { n: trBudget };
  for (const tab of Object.keys(byTab)) {
    const store = privateSrc ? us : env.KV; if (!store) continue;
    const cur = await getItems(store, tab); const ids = new Set(cur.map(i => i.id)); const fresh = [];
    await translateItems(env, byTab[tab].filter(it => !ids.has(it.id) || privateSrc), budget);
    const migrated = await translateItems(env, cur, budget);
    if (privateSrc) await rememberTr(us, [...byTab[tab], ...cur]); // so the shared cache can forget this user's text on delete
    for (const it of byTab[tab]) {
      if (ids.has(it.id)) {
        if (privateSrc) { const i = cur.findIndex(c => c.id === it.id); if (i >= 0 && JSON.stringify({ ...cur[i], ts: 0 }) !== JSON.stringify({ ...it, ts: 0 })) cur[i] = { ...it, ts: cur[i].ts }; }
        continue;
      }
      ids.add(it.id); fresh.push(it);
    }
    if (fresh.length || privateSrc || migrated) await store.put('items:' + tab, JSON.stringify([...fresh, ...cur].slice(0, CAP)));
    added.push(...fresh);
  }
  return added;
}

// Remembers which shared translation-cache rows were produced from this user's private text, so deleting the account
// can remove them from tr_cache too (bounded: 800 hashes per user).
async function rememberTr(us, items) {
  try {
    const hs = await trHashes(items); if (!hs.length) return;
    const cur = (await us.get('tr:hashes', 'json')) || [];
    const set = new Set(cur.concat(hs));
    await us.put('tr:hashes', JSON.stringify([...set].slice(-800)));
  } catch { }
}

// ---------- Telegram ----------
const escH = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function tg(env, method, body, token) {
  const tok = token || (env && env.BOT_TOKEN);
  if (!tok) return { ok: false, description: 'no BOT_TOKEN' };
  try {
    const r = await fetchT(`https://api.telegram.org/bot${tok}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 10000);
    return await r.json().catch(() => ({ ok: false }));
  } catch { return { ok: false, description: 'telegram unreachable' }; }
}

async function tgForm(env, method, form, token) {
  const tok = token || (env && env.BOT_TOKEN);
  if (!tok) return { ok: false, description: 'no BOT_TOKEN' };
  try {
    const r = await fetchT(`https://api.telegram.org/bot${tok}/${method}`, { method: 'POST', body: form }, 15000);
    return await r.json().catch(() => ({ ok: false }));
  } catch { return { ok: false, description: 'telegram unreachable' }; }
}

// One config value for every invite/share link. Set BOT_USERNAME and redeploy to rename the bot.
let cachedBotUsername = '';
let botProfileOk = false;
export async function resolveBotUsername(env) {
  const fromEnv = String((env && env.BOT_USERNAME) || '').replace(/^@/, '').trim();
  if (fromEnv) return fromEnv;
  if (cachedBotUsername) return cachedBotUsername;
  try {
    const me = await tg(env, 'getMe', {});
    const u = me && me.ok && me.result && me.result.username;
    if (u) { cachedBotUsername = String(u).replace(/^@/, ''); return cachedBotUsername; }
  } catch {}
  return FALLBACK_BOT_USERNAME;
}

const BOT_SHORT_DESC = {
  en: 'Your uni timetable, grades & notices in English — for international students in Korea. Free · Starting at Kyungsung.',
  ko: '유학생을 위한 영어 시간표·성적·공지 앱. 무료 · 경성대부터 시작.',
};
// Shown before /start: English paragraph + one Korean line (max 512).
const BOT_DESC_TEXT = 'Korean Universities is a free Telegram app for international students in Korea. Check your timetable, grades/GPA, e-class assignments and campus notices in English. It was made by an international student. Each student signs in with their own university portal account, and your data stays private — never shared with other students.\n\n경성대를 시작으로, 시간표·성적·공지를 영어로 볼 수 있는 무료 앱입니다. 본인 포털로만 로그인하며 데이터는 비공개로 보관됩니다.';
const BOT_DISPLAY_NAME = 'Korean Universities';

export async function ensureBotProfile(env, origin, { photo = false } = {}) {
  const out = {};
  out.name = await tg(env, 'setMyName', { name: BOT_DISPLAY_NAME });
  for (const lang of ['', ...LANGS]) {
    const L = lang || 'en';
    const body = { short_description: t('bot.short', {}, L) }; if (lang) body.language_code = lang;
    out['short_' + (lang || 'default')] = await tg(env, 'setMyShortDescription', body);
  }
  out.short_ko = await tg(env, 'setMyShortDescription', { short_description: '유학생을 위한 영어 시간표·성적·공지 앱. 무료 · 경성대부터 시작.', language_code: 'ko' });
  for (const lang of ['', ...LANGS]) {
    const L = lang || 'en';
    const body = { description: t('bot.description', {}, L) }; if (lang) body.language_code = lang;
    out['desc_' + (lang || 'default')] = await tg(env, 'setMyDescription', body);
  }
  out.desc_ko = await tg(env, 'setMyDescription', { description: t('bot.description', {}, 'en'), language_code: 'ko' });
  for (const lang of ['', ...LANGS]) {
    const L = lang || 'en';
    const body = { commands: [{ command: 'start', description: t('bot.cmdStart', {}, L) }, { command: 'delete', description: t('bot.cmdDelete', {}, L) }] };
    if (lang) body.language_code = lang;
    out['cmds_' + (lang || 'default')] = await tg(env, 'setMyCommands', body);
  }
  if (photo) out.photo = await setBotProfilePhoto(env, origin);
  if (photo) out.stickers = await ensureStickerSet(env, origin, tg, tgForm);
  cachedBotUsername = '';
  out.username = await resolveBotUsername(env);
  return out;
}

async function setBotProfilePhoto(env, origin) {
  const base = String(origin || (env && env.APP_ORIGIN) || DEFAULT_ORIGIN).replace(/\/$/, '');
  const urls = ['/promo/avatar_640.jpg', '/promo/avatar_640.png'];
  let buf = null, type = 'image/jpeg', name = 'avatar.jpg';
  for (const path of urls) {
    try {
      let r = null;
      if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        try { r = await env.ASSETS.fetch(new Request('https://assets' + path)); } catch {}
      }
      if (!r || !r.ok) r = await fetch(base + path);
      if (!r || !r.ok) continue;
      type = (r.headers.get('content-type') || '').split(';')[0].trim() || (path.endsWith('.png') ? 'image/png' : 'image/jpeg');
      buf = await r.arrayBuffer();
      if (buf && buf.byteLength > 1000) { name = path.endsWith('.png') ? 'avatar.png' : 'avatar.jpg'; break; }
      buf = null;
    } catch { buf = null; }
  }
  if (!buf) return { ok: false, description: 'avatar not on /promo/avatar_640.jpg yet — set in BotFather or rerun setup' };
  // Bot API requires a static JPG for InputProfilePhotoStatic.
  if (type.includes('png')) return { ok: false, description: 'avatar is PNG; convert to JPG and rerun setup, or set it in BotFather' };
  const form = new FormData();
  form.append('photo', JSON.stringify({ type: 'static', photo: 'attach://avatar' }));
  form.append('avatar', new Blob([buf], { type: 'image/jpeg' }), 'avatar.jpg');
  return tgForm(env, 'setMyProfilePhoto', form);
}

async function maybeEnsureBotProfile(env) {
  if (botProfileOk || !env || !env.BOT_TOKEN) return;
  try {
    if (env.KV) {
      const already = await env.KV.get('bot:profile:v2');
      if (already) { botProfileOk = true; return; }
    }
    await ensureBotProfile(env);
    if (env.KV) await env.KV.put('bot:profile:v2', new Date().toISOString(), { expirationTtl: 30 * 86400 });
    botProfileOk = true;
  } catch {}
}

async function prepareInviteShare(env, origin, code, username, uid) {
  const links = inviteLinks(code, username);
  const base = String(origin || (env && env.APP_ORIGIN) || DEFAULT_ORIGIN).replace(/\/$/, '');
  const photo = base + '/promo/share-1200x630.jpg';
  const caption = inviteShareText(links.link, username).slice(0, 1024);
  const r = await tg(env, 'savePreparedInlineMessage', {
    user_id: Number(uid),
    allow_user_chats: true,
    allow_bot_chats: true,
    allow_group_chats: true,
    allow_channel_chats: true,
    result: {
      type: 'photo',
      id: 'invite',
      photo_url: photo,
      thumbnail_url: photo,
      photo_width: 1200,
      photo_height: 630,
      title: 'Korean Universities',
      description: 'Free unofficial app for timetable, grades and notices. Starting with Kyungsung University.',
      caption,
    },
  });
  return (r && r.ok && r.result && r.result.id) ? String(r.result.id) : '';
}

async function invitePayload(env, uid, origin, { lang: knownLang = '' } = {}) {
  const username = await resolveBotUsername(env);
  const lang = knownLang || (await userLang(env, uid)) || 'en';
  const inv = await inviteSummary(env, uid, { username, lang });
  let preparedId = '';
  try { preparedId = await prepareInviteShare(env, origin, inv.code, username, uid); } catch {}
  try { await maybeEnsureBotProfile(env); } catch {}
  return { ...inv, preparedId, username };
}

function escOg(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function inviteOgPage(env, origin, raw) {
  const username = await resolveBotUsername(env);
  const code = parseRefCode(raw) || parseRefCode(String(raw || '').replace(/^\//, ''));
  const links = code ? inviteLinks(code, username) : inviteLinks('', username);
  const start = code ? links.start : ('https://t.me/' + username);
  const img = String(origin || DEFAULT_ORIGIN).replace(/\/$/, '') + '/promo/share-1200x630.png';
  const title = 'Korean Universities';
  const desc = 'A free Telegram app for international students in Korea. Timetable, grades/GPA and school notices in English, starting with Kyungsung University. Unofficial — not affiliated with the university.';
  const html = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escOg(title)}</title>
<meta name="description" content="${escOg(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escOg(title)}">
<meta property="og:description" content="${escOg(desc)}">
<meta property="og:image" content="${escOg(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escOg(title)}">
<meta name="twitter:description" content="${escOg(desc)}">
<meta name="twitter:image" content="${escOg(img)}">
<meta http-equiv="refresh" content="0;url=${escOg(start)}">
<link rel="stylesheet" href="/tokens.css?v=ee4aae642e">
</head><body style="font-family:system-ui,sans-serif;padding:48px 24px;text-align:center;background:#0B0820;color:#fff">
<p>Opening <b>Korean Universities</b> in Telegram…</p>
<p><a href="${escOg(start)}" style="color:#9ad">${escOg(prettyInviteLink(start))}</a></p>
</body></html>`;
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
const itemsText = (items, lang = 'en') => { const lines = items.slice(0, 5).map(i => `${TAB_META[i.tab][0]} <b>${escH(String(i.title).slice(0, 90))}</b>${i.due ? ' · ⏰ ' + escH(i.due) : ''}`); return `🎓 <b>${t('notify.newCount', { n: items.length }, lang)}</b>\n\n${lines.join('\n')}${items.length > 5 ? '\n' + t('notify.andMore', { n: items.length - 5 }, lang) : ''}`; };
// private chat id == Telegram user id, so a student's notifications only ever go to that student
async function notify(env, uid, origin, added, prefs) {
  const items = added.filter(i => (prefs.alerts || {})[i.tab] !== false);
  if (prefs.paused || !items.length || !validUid(uid) || !(env.BOT_TOKEN || env.BOT_TOKEN_OLD)) return false;
  const us = new UserStore(env, uid);
  const startedNew = !!(await us.get('bot:new_started'));
  const lang = (await userLang(env, uid)) || 'en';
  const text = itemsText(items, lang);
  const openApp = { text: t('notify.openApp', {}, lang), web_app: { url: origin + '/?tab=' + items[0].tab } };
  if ((startedNew || !env.BOT_TOKEN_OLD) && env.BOT_TOKEN) {
    const r = await tg(env, 'sendMessage', { chat_id: Number(uid), parse_mode: 'HTML', disable_web_page_preview: true, text,
      reply_markup: { inline_keyboard: [[openApp]] } });
    if (r.ok) return true;
  }
  // Until they /start the new bot, keep delivering on the old one and point them to the move.
  if (env.BOT_TOKEN_OLD) {
    const username = await resolveBotUsername(env);
    const moved = text + '\n\n➡️ ' + t('notify.movedLine', { handle: '@' + username }, lang);
    const r = await tg(env, 'sendMessage', {
      chat_id: Number(uid), parse_mode: 'HTML', disable_web_page_preview: true, text: moved,
      reply_markup: { inline_keyboard: [[{ text: 'Open @' + username, url: 'https://t.me/' + username }]] },
    }, env.BOT_TOKEN_OLD);
    return !!r.ok;
  }
  return false;
}

async function handleNewStart(env, origin, m) {
  const appOrigin = (env.APP_ORIGIN || origin || DEFAULT_ORIGIN).replace(/\/$/, '');
  const us = new UserStore(env, m.from.id);
  try { await markNewBotStarted(us); } catch {}
  const lang = (await userLang(env, m.from.id)) || telegramLang(m.from);
  try { if (!(await userLang(env, m.from.id))) await setUserLang(env, m.from.id, lang); } catch {}
  const del = /^\/delete\b/.test(m.text || '');
  const invited = del ? null : await handleBotStart(env, m.from.id, m.text || '');
  const openUrl = appOrigin + (del ? '/?tab=privacy' : '/');
  const markup = { inline_keyboard: [[{ text: del ? t('bot.openAccount', {}, lang) : t('bot.openApp', {}, lang), web_app: { url: openUrl } }]] };
  if (del) {
    await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', text: t('bot.deleteHelp', {}, lang), reply_markup: markup });
    return;
  }
  try { await sendFlowSticker(env, m.chat.id, 'start', appOrigin, tg); } catch {}
  const caption = startWelcomeCaption(!!(invited && invited.ok), lang);
  const photo = appOrigin + '/promo/share-1200x630.jpg';
  const sent = await tg(env, 'sendPhoto', { chat_id: m.chat.id, photo, caption, parse_mode: 'HTML', reply_markup: markup });
  if (!sent.ok) await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', text: caption, reply_markup: markup });
}

async function handleLegacyStart(env, origin, m) {
  const invited = await handleBotStart(env, m.from.id, m.text || '');
  const username = await resolveBotUsername(env);
  const payload = startPayload(m.text || '');
  const code = parseRefCode(payload) || parseRefCode(m.text || '') || (invited && invited.code) || '';
  const start = code ? `https://t.me/${username}?start=${code}` : `https://t.me/${username}`;
  const lang = telegramLang(m.from);
  const handle = '@' + username;
  await tg(env, 'sendMessage', {
    chat_id: m.chat.id, parse_mode: 'HTML', disable_web_page_preview: true,
    text: movedToNewBotHtml(username, lang),
    reply_markup: { inline_keyboard: [[{ text: t('bot.movedButton', { handle }, lang), url: start }]] },
  }, env.BOT_TOKEN_OLD || env.BOT_TOKEN);
}

async function setupLegacyBot(env, origin) {
  const tok = env.BOT_TOKEN_OLD;
  if (!tok || tok === env.BOT_TOKEN) return { ok: false, description: 'no BOT_TOKEN_OLD' };
  const appOrigin = String(origin || env.APP_ORIGIN || DEFAULT_ORIGIN).replace(/\/$/, '');
  const username = await resolveBotUsername(env);
  const hook = env.TG_WEBHOOK_SECRET
    ? await tg(env, 'setWebhook', { url: appOrigin + '/tg/legacy', secret_token: env.TG_WEBHOOK_SECRET, allowed_updates: ['message'] }, tok)
    : { ok: false, description: 'no TG_WEBHOOK_SECRET' };
  const short = 'We moved to @' + username + '. Open that bot to keep using the app.';
  const desc = 'KS School Updates has moved to @' + username + ' (Korean Universities). Open the new bot to keep your timetable, grades and notices in English.\n\n경성대 앱이 @' + username + ' 으로 이전했습니다. 새 봇을 열어주세요.';
  await tg(env, 'setMyShortDescription', { short_description: short }, tok);
  await tg(env, 'setMyDescription', { description: desc }, tok);
  await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Open the new bot' }] }, tok);
  return hook;
}

// ---------- public campus boards (shared by everyone) ----------
const BOARDS = [['MN091', 'news', 'Campus notices'], ['MN092', 'news', 'External news'], ['MN200', 'news', 'Notice (EN)'], ['MN094', 'scholar', 'Scholarships'], ['MN095', 'jobs', 'Jobs']];
const ROW_RE = /href='\?mCode=(MN\d+)&mode=view&mgr_seq=(\d+)&board_seq=(\d+)'>([\s\S]*?)<\/a>[\s\S]*?<td class="date">([^<]*)<\/td>/g;
const decode = t => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
export function parseBoard(html, code, tab, label) {
  const out = []; let m; ROW_RE.lastIndex = 0;
  while ((m = ROW_RE.exec(html))) out.push({ tab, label, id: code + ':' + m[3], title: decode(m[4].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()), date: m[5].trim(), url: `https://kscms.ks.ac.kr/kor/CMS/Board/Board.do?mCode=${m[1]}&mode=view&mgr_seq=${m[2]}&board_seq=${m[3]}` });
  return out;
}
const slim = items => items.slice(0, 10).map(i => ({ tab: i.tab, title: String(i.title).slice(0, 120), due: i.due || '' }));
async function publicAdded(env, origin, added) { if (!added.length) return 0; const n = await enqueueAll(env, { items: slim(added) }); await drainOutbox(env, origin, 20); return n; }
async function checkBoards(env, origin) {
  const errors = []; const lists = await Promise.all(BOARDS.map(async ([code, tab, label]) => {
    try { const r = await fetchT('https://kscms.ks.ac.kr/kor/CMS/Board/Board.do?mCode=' + code, { headers: { 'user-agent': 'Mozilla/5.0 (ks-school-app)' }, cf: { cacheTtl: 60 } }, 12000);
      if (!r.ok) throw new Error('HTTP ' + r.status); return parseBoard(await r.text(), code, tab, label);
    } catch (e) { errors.push(label + ': ' + e.message); return []; } }));
  const b = await getBoard(env); const firstRun = !b.baselined;
  const added = await ingest(env, null, lists.flat(), false);
  b.baselined = true; b.lastCheck = new Date().toISOString(); if (added.length && !firstRun) b.lastNewAt = b.lastCheck;
  if (errors.length) b.lastError = errors.join('; ').slice(0, 300); else delete b.lastError;
  await putBoard(env, b);
  const queued = firstRun ? 0 : await publicAdded(env, origin, added);
  return { added: firstRun ? 0 : added.length, baseline: firstRun ? added.length : 0, errors, queued };
}
export async function drainOutbox(env, origin, limit = 20) {
  const rows = await takeOutbox(env, limit); let sent = 0; const done = [];
  for (const r of rows) { let p = {}, prefs = {}; try { p = JSON.parse(r.payload); prefs = JSON.parse(r.prefs || '{}') || {}; } catch { }
    if (await notify(env, r.uid, origin, (p.items || []).filter(i => TAB_META[i.tab]), { paused: !!prefs.paused, alerts: prefs.alerts || {} })) { sent++; done.push(r.id); } }
  // A row is deleted only after a successful send: a failed notification stays queued and is retried, never lost.
  if (done.length) await dropOutbox(env, done);
  return { taken: rows.length, sent, kept: rows.length - done.length };
}

// ---------- portal sign-in with lockout protection ----------
// Kyungsung locks an account after 5 wrong passwords, so the app stops well before that: a short wait after the first
// and second rejection (15 min, then 1 h) and a HARD stop after the third. A hard-stopped student ID gets no portal
// request at all until it signs in successfully elsewhere (a good password clears the guard) or the owner resets it.
// Strike state is tied to the student ID (global), so another Telegram account cannot burn someone's attempts.
const BACKOFF_MS = [15 * 60e3, 60 * 60e3];
const HARD_STOP_FAILS = 3;
const SID_PER_DAY = 2;
const HARD_MSG = 'Three wrong passwords were tried for this student ID, so the app stopped trying. Sign in on the Kyungsung portal directly — a successful sign-in there clears the stop — or ask the app owner to reset it.';
// Per-user AI budget, keyed by the KST day (UTC+9). The reset time is the next midnight in Seoul.
const AI_DAY_LIMIT = 30;
function aiDay(now = Date.now()) {
  const date = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  return { key: 'ai:d:' + date, date, resetAt: new Date(Date.parse(date + 'T00:00:00Z') + 864e5 - 9 * 3600e3).toISOString() };
}
const portalBusyMsg = lang => t('login.manySigningIn', {}, lang || 'en');
async function guardState(env, us, sid) {
  const ug = (await us.get('login:guard', 'json')) || {};
  const mine = ug.sid === sid ? ug : { fails: 0, until: 0 }; // a strike only counts for the ID it was earned on
  const sg = await getGuard(env, sid);
  return { fails: Math.max(mine.fails || 0, sg.fails || 0), until: Math.max(mine.until || 0, sg.until || 0), hard: !!(mine.hard || sg.hard) };
}
const blockedResp = (g, extra = {}) => ({ ok: false, error: 'locked', status: 'login_blocked', hard: !!g.hard, fails: g.fails, retryAt: g.hard ? null : new Date(g.until).toISOString(), retryInSec: g.hard ? 0 : Math.max(1, Math.ceil((g.until - Date.now()) / 1000)), message: g.hard ? HARD_MSG : undefined, ...extra });
const sidDayKey = now => 'login:sids:' + new Date(now).toISOString().slice(0, 10);
// One Telegram account may attempt at most two DIFFERENT student IDs per day (stops ID probing across accounts).
async function sidCap(env, us, sid, now = Date.now()) {
  const key = sidDayKey(now); const list = (await us.get(key, 'json')) || [];
  if (list.some(x => x && x.sid === sid)) return { blocked: false };
  if (list.length >= SID_PER_DAY) return { blocked: true };
  await us.put(key, JSON.stringify([...list, { sid, at: now }]), { expirationTtl: 2 * 86400 });
  return { blocked: false };
}
export async function guardedLogin(env, us, uid, id, pw, { saved = false, jar: useJar = null } = {}) {
  const sid = await sidHash(env, id); const g = await guardState(env, us, sid); const now = Date.now();
  if (g.hard || g.until > now) return { blocked: true, guard: g };
  const fp = await pwFingerprint(env, uid, pw);
  if (saved && (await us.get('portal:lock')) === fp) return { blocked: true, savedRejected: true, guard: g };
  // App-wide cap, counted in D1 BEFORE any portal request and after the per-ID guard checks: reaching it is
  // not a strike and leaves the existing three-strike stop exactly as it is.
  const rate = await takePortalSlot(env);
  if (!rate.ok) return { busy: true, retryAfter: rate.retryAfter };
  const jar = useJar || new Jar([], 45); const trail = [];
  try {
    const { menu } = await portalLogin(jar, id, pw, m => trail.push(m));
    if (g.fails || g.until || g.hard) { await us.delete('login:guard'); await setGuard(env, sid, null); }
    if (await us.get('portal:lock')) await us.delete('portal:lock');
    return { jar, menu, sid, trail };
  } catch (e) {
    if (e instanceof LoginFailed) {
      const fails = g.fails + 1; const hard = fails >= HARD_STOP_FAILS;
      const ng = hard ? { fails, until: 0, hard: 1 } : { fails, until: now + BACKOFF_MS[Math.min(fails, BACKOFF_MS.length) - 1] };
      if (hard) await us.delete('login:guard'); else await us.put('login:guard', JSON.stringify({ ...ng, sid }), { expirationTtl: 7 * 86400 });
      await setGuard(env, sid, ng);
      if (saved) {
        await us.put('portal:lock', fp); // remember that the saved password is known-bad; never retry it on its own
        const c = await us.get('cred', 'json'); if (c) await us.put('cred', JSON.stringify({ id: c.id })); // forget the rejected saved password
      }
      return { rejected: true, guard: ng, sid };
    }
    await portalLogout(jar); e.trail = trail; throw e;
  }
}
const REJECT_MSG = 'Kyungsung rejected the password. To protect your account (the portal locks after 5 wrong tries), the app will not retry on its own.';

async function clearPrivate(env, us, uid) {
  for (const k of ['items:eclass', 'items:portal', 'eclass:jar', 'eclass:pending', 'eclass:flow', 'portal:jar', 'eclass:connectAt', 'profile']) await us.delete(k);
  const st = await getState(us); st.privateSync = { ...DEFAULT_STATE.privateSync }; st.privateBaselined = false; await putState(us, st);
  await touchUser(env, uid, { eclass_until: null, alive_at: null });
}
// deletes everything stored for one Telegram user (account deletion, or the student ID moved to another Telegram account)
export async function wipeUser(env, uid) {
  const us = new UserStore(env, uid);
  for (const k of ['portal:jar']) { const j = await us.get(k, 'json'); if (j) await portalLogout(new Jar(j, 3)); }
  const u = await getUser(env, uid); if (u && u.sid_hash) await unbindSid(env, u.sid_hash, uid);
  const hashes = (await us.get('tr:hashes', 'json')) || [];
  if (hashes.length) await purgeTrHashes(env, hashes); // forget this user's private strings in the shared cache
  if (env.DB) { // invite rows: this user's own code and any record that they were referred
    try {
      await env.DB.prepare('DELETE FROM referral_events WHERE referred_uid = ?1').bind(String(uid)).run();
      await env.DB.prepare('DELETE FROM referral_events WHERE code IN (SELECT code FROM referrals WHERE uid = ?1)').bind(String(uid)).run();
      await env.DB.prepare('DELETE FROM referrals WHERE uid = ?1').bind(String(uid)).run();
    } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  }
  await wipeWaitlist(env, uid);
  await us.wipe();
}

async function storePrivate(env, us, uid, origin, items, trBudget = 80) {
  const st = await getState(us); const first = !st.privateBaselined;
  const added = await ingest(env, us, items, true, trBudget);
  if (first) { st.privateBaselined = true; await putState(us, st); return { added: added.length, notified: false }; }
  const notified = await notify(env, uid, origin, added.filter(i => NOTIFY_TYPES.includes(i.type)), st);
  return { added: added.length, notified };
}
const isOwner = (env, uid) => !!env.OWNER_UID && String(env.OWNER_UID) === String(uid);
const debugPut = (env, us, uid, k, v) => isOwner(env, uid) ? us.put('debug:' + k, JSON.stringify(v), { expirationTtl: 86400 }) : null; // page dumps only for the owner's own account

// POST /api/login: real portal sign-in with the student's own ID + password, then a first sync.
export const LOGIN_BUSY_TTL_SEC = 90;
export function loginBusyBody(until, now = Date.now()) {
  return { ok: false, error: 'busy', message: 'A sign-in is already running.', retryAt: new Date(until).toISOString(), retryAfter: Math.max(1, Math.ceil((until - now) / 1000)) };
}
export function readLoginBusyUntil(raw, now = Date.now()) {
  if (raw == null) return 0;
  let until = 0;
  if (typeof raw === 'object') until = +raw.until || 0;
  else if (typeof raw === 'string') { try { const o = JSON.parse(raw); if (o && typeof o === 'object') until = +o.until || 0; } catch {} }
  return until > now ? until : 0;
}
export async function handleLogin(req, env, uid, origin) {
  const us = new UserStore(env, uid);
  const b = await req.json().catch(() => ({}));
  const consent = await us.get('consent', 'json');
  if (!consent || consent.v !== CONSENT_VERSION) return json({ ok: false, error: 'consent_required', version: CONSENT_VERSION }, 428);
  const uniRow = await getUser(env, uid);
  if (!isUniversityReady(uniRow && uniRow.university_id)) return json({ ok: false, error: 'university_not_ready' }, 400);
  if (!secretsReady(env)) return json({ ok: false, error: 'not_configured' }, 503);
  const id = String(b.id || '').trim(), pw = String(b.password || ''), keep = !!b.keep;
  if (!/^[A-Za-z0-9]{4,20}$/.test(id) || !pw || pw.length > 128) return json({ ok: false, error: 'invalid', message: 'Enter your student ID and portal password.' }, 400);
  const busyRaw = await us.get('login:busy');
  if (busyRaw) {
    const until = readLoginBusyUntil(busyRaw) || (Date.now() + LOGIN_BUSY_TTL_SEC * 1000);
    return json(loginBusyBody(until), 409);
  }
  // Check the lockout guard BEFORE any portal request: a blocked attempt must never touch the portal at all.
  const sid0 = await sidHash(env, id); const g0 = await guardState(env, us, sid0);
  if (g0.hard || g0.until > Date.now()) return json(blockedResp(g0), 429);
  if ((await sidCap(env, us, sid0)).blocked) return json({ ok: false, error: 'sid_limit', status: 'login_blocked', message: 'For safety, one Telegram account can try two different student IDs per day. Try again tomorrow.' }, 429);
  const busyUntil = Date.now() + LOGIN_BUSY_TTL_SEC * 1000;
  await us.put('login:busy', JSON.stringify({ until: busyUntil }), { expirationTtl: LOGIN_BUSY_TTL_SEC });
  try {
    const old = await us.get('portal:jar', 'json'); if (old) { await portalLogout(new Jar(old, 3)); await us.delete('portal:jar'); }
    let L;
    try { L = await guardedLogin(env, us, uid, id, pw); }
    catch (e) {
      await debugPut(env, us, uid, 'login', { at: new Date().toISOString(), error: String(e.message).slice(0, 200), trail: e.trail || [] });
      const reason = portalReasonCode(e.message);
      const lang = (await userLang(env, uid)) || 'en';
      const key = ({ sso: 'login.portalSso', down: 'login.portalDown', rejected: 'login.wrong', duplicate: 'login.portalDuplicate', menu: 'login.portalMenu' })[reason] || 'login.portalFailed';
      return json({ ok: false, error: 'portal_unavailable', reason, message: t(key, {}, lang) }, 502);
    }
    if (L.blocked) return json(blockedResp(L.guard), 429);
    if (L.busy) return json({ ok: false, error: 'busy', rateLimited: true, retryAfter: L.retryAfter, message: portalBusyMsg(await userLang(env, uid)) }, 429);
    if (L.rejected) return json({ ...blockedResp(L.guard), error: 'wrong', message: L.guard.hard ? HARD_MSG : REJECT_MSG, attemptsLeft: L.guard.hard ? 0 : Math.max(0, 5 - L.guard.fails) }, 401);
    // signed in: bind this student ID to this Telegram user only
    // A student ID points at one Telegram account at a time. Move the binding only: the previous account's data is
    // never erased by someone else's sign-in (its owner may still need it, and a shared ID must not ping-pong-wipe).
    const prevUid = await uidForSid(env, L.sid);
    if (prevUid && String(prevUid) !== String(uid)) await unbindSid(env, L.sid, prevUid);
    const prev = await us.get('cred', 'json');
    if (prev && prev.id && prev.id.toLowerCase() !== id.toLowerCase()) await clearPrivate(env, us, uid); // switching student accounts: never mix data
    await bindSid(env, uid, L.sid);
    await us.put('cred', JSON.stringify(keep ? { id, pw } : { id }));
    const portal = await scrapePortalJar(L.jar, L.menu);
    await debugPut(env, us, uid, 'portal', { at: new Date().toISOString(), shapes: portal.shapes, errors: portal.errors });
    await savePortalProfile(us, portal.profile);
    const sp = await storePrivate(env, us, uid, origin, portal.items);
    const eclassOn = !!(await us.get('eclass:jar'));
    if (!eclassOn) await us.put('portal:jar', JSON.stringify(L.jar.toJSON()), { expirationTtl: 900 }); // lets "Connect e-class" reuse this sign-in (no second login)
    else await portalLogout(L.jar);
    const now = Date.now(); const at = new Date(now).toISOString();
    await setSync(us, { status: 'ok', message: portal.errors.length ? 'partial: ' + portal.errors.join('; ').slice(0, 200) : '', lastSynced: at, lastRunAt: at, userRunAt: at, nextAllowedAt: new Date(now + SYNC_EVERY_MS).toISOString(), portal: { ok: true, at, items: portal.items.length, added: sp.added, errors: portal.errors } });
    await markReferredSignedIn(env, uid);
    const s = await issueSession(env, us, uid, keep, now);
    const me = await readDisplayProfile(us, '');
    try { await sendFlowSticker(env, uid, 'login', origin, tg); } catch {}
    return json({ ok: true, token: s.token, exp: new Date(s.exp).toISOString(), keep, savedPassword: keep, eclass: { connected: eclassOn }, portal: { items: portal.items.length }, me, invitePrompt: !(await us.get('invite:prompted')) });
  } finally { await us.delete('login:busy'); }
}

// Allowlist entries are origins plus path prefixes. Origin and pathname are compared (not startsWith on the whole URL),
// so a lookalike host (canvas.ks.ac.kr.evil.tld) or a sibling path (…/courses-evil) can never be proxied.
function allowTarget(allow, raw) {
  let base; try { base = new URL(allow[0]); } catch { return { error: 'url not allowed' }; }
  let t; try { t = new URL(String(raw || ''), base.origin); } catch { return { error: 'bad url' }; }
  if (t.protocol !== 'https:' && t.protocol !== 'http:') return { error: 'bad url' };
  if (t.username || t.password) return { error: 'bad url' };
  const ok = allow.some(a => {
    let b; try { b = new URL(a); } catch { return false; }
    if (b.origin !== t.origin) return false;
    const bp = b.pathname.replace(/\/+$/, '') || '/';
    return t.pathname === bp || t.pathname.startsWith(bp === '/' ? '/' : bp + '/');
  });
  return ok ? { url: t } : { error: 'url not allowed' };
}

// ---------- course materials (per student, read-only) ----------
// A material is either a Canvas file (proxied on demand) or a LearningX document (opened in the econtents viewer
// by the student's own tap). Lecture/attendance items are listed as links and NEVER requested by the server.
const MAT_TTL_MS = 30 * 60e3, MAT_TOKEN_MS = 5 * 60e3, MAT_SEND_MAX = 20 * 1024 * 1024, MAT_SEND_HOUR = 10;
const DOC_EXT = new Set(['pdf', 'ppt', 'pptx', 'doc', 'docx', 'hwp', 'hwpx', 'xls', 'xlsx', 'zip', 'txt']);
const WEEKLY_FILE_TYPES = new Set(['file', 'pdf']);
const WEEKLY_LINK_TYPES = new Set(['video', 'movie', 'mp4', 'everlec', 'screenlecture', 'readystream', 'zoom', 'webvideo', 'youtube']);
const extOf = name => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
const httpsUrl = raw => { let s = String(raw || '').trim(); if (!s) return ''; if (!/^https?:\/\//i.test(s)) s = 'https://' + s; try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
const matHostOk = host => { host = String(host || '').toLowerCase(); return host === 'canvas.ks.ac.kr' || host === 'kr.object.gov-ncloudstorage.com' || host === 'ncloudstorage.com' || host.endsWith('.ncloudstorage.com'); };
export function materialsFromWeekly(weeks) {
  const out = [];
  for (const w of Array.isArray(weeks) ? weeks : []) {
    const wpos = Number(w && w.position) || 0;
    const title = clean(w && w.title, 40);
    const items = [];
    for (const mi of ((w && w.module_items) || [])) {
      const cd = (mi && mi.content_data) || {};
      const icd = cd.item_content_data || null;
      const ct = String((icd && icd.content_type) || (mi && mi.content_type) || '').toLowerCase();
      const fname = icd && icd.file_name ? clean(icd.file_name, 200) : '';
      const id = clean(mi && (mi.module_item_id || mi.content_id), 40);
      if (!id) continue;
      const base = { week: Number(cd.week_position) || wpos, weekTitle: title, name: clean((mi && mi.title) || fname, 200), ext: '', size: 0, updated: clean((icd && (icd.updated_at || icd.created_at)) || cd.updated_at, 40), source: 'weekly', id: 'lx:' + id, due: clean(cd.due_at || (mi && mi.due_at), 40), lock: clean(cd.lock_at || (mi && mi.lock_at), 40) };
      if (String(mi.content_type || '').toLowerCase() === 'assignment' || ct === 'assignment') {
        items.push({ ...base, kind: 'assignment', canDownload: false, openUrl: httpsUrl(mi.url) });
        continue;
      }
      const doc = !!icd && (WEEKLY_FILE_TYPES.has(ct) || (fname && DOC_EXT.has(extOf(fname))));
      const att = !!(cd.use_attendance || mi.use_attendance); // LearningX keeps the flag in content_data
      if (doc && !att) { // a handout: the student's own tap opens the viewer, and the document downloads directly
        const name = fname || base.name;
        const cid = clean(icd.content_id, 40);
        items.push({ ...base, id: 'lx:' + (cid || id), kind: 'file', name, ext: extOf(name), size: Math.max(0, Number(icd.total_file_size) || 0), canDownload: !!cid, contentId: cid, viewUrl: httpsUrl(icd.view_url) });
        continue;
      }
      const lecture = att || WEEKLY_LINK_TYPES.has(ct) || (String((mi && mi.content_type) || '').toLowerCase() === 'attendance_item' && !doc);
      items.push({ ...base, kind: lecture ? 'lecture' : 'link', canDownload: false, openUrl: httpsUrl(mi.url) });
    }
    if (items.length) out.push({ week: wpos, title, items });
  }
  return out;
}
// Merge Canvas files (no week -> "Course files") with the weekly list; newest week first, current week marked.
export function mergeMaterials(course, files, weekly) {
  const groups = new Map();
  const push = (week, title, it) => {
    const k = week == null ? 'files' : 'w' + week;
    if (!groups.has(k)) groups.set(k, { week: week == null ? null : Number(week), title: title || '', items: [] });
    groups.get(k).items.push(it);
  };
  for (const f of Array.isArray(files) ? files : []) {
    const id = clean(f && f.id, 40); if (!/^\d+$/.test(id)) continue;
    const name = clean((f && (f.display_name || f.filename)) || '', 200); if (!name) continue;
    push(null, 'Course files', { kind: 'file', name, ext: extOf(name), size: Math.max(0, Number(f.size) || 0), updated: clean(f.updated_at || f.modified_at, 40), source: 'canvas', id, canDownload: true, url: httpsUrl(f.url) || ('https://canvas.ks.ac.kr/files/' + id + '/download') });
  }
  for (const w of weekly || []) for (const it of w.items) push(it.week, w.title, it);
  const weeks = [...groups.values()].sort((a, b) => (a.week == null ? -1 : b.week == null ? 1 : b.week - a.week));
  const now = Date.now(); let cur = null, curAt = 0;
  for (const w of weeks) {
    if (w.week == null) continue;
    const latest = Math.max(0, ...w.items.map(i => Date.parse(i.updated || i.due || i.lock || '')).filter(x => x && x <= now));
    if (latest > curAt) { curAt = latest; cur = w; }
  }
  if (cur) cur.current = true;
  // the student has already seen the course if nothing is dated; no dot then.
  for (const w of weeks) w.items = w.items.filter(i => i && i.kind);
  return { course, weeks, unavailable: [] };
}
async function buildMaterials(jar, courseId) {
  const unavailable = [];
  let name = '';
  try { const c = await canvasCourse(jar, courseId); name = clean(c && c.name, 120); } catch (e) { if (e && e.expired) throw e; }
  let files = [];
  try { files = await canvasFiles(jar, courseId); } catch (e) { if (e && e.expired) throw e; unavailable.push('canvas'); }
  let weekly = [];
  try { const w = await weeklyModules(jar, courseId); if (w && Array.isArray(w.weeks)) weekly = materialsFromWeekly(w.weeks); else unavailable.push('weekly'); } catch (e) { if (e && e.expired) throw e; unavailable.push('weekly'); }
  const data = mergeMaterials({ id: Number(courseId) || String(courseId), name }, files, weekly);
  data.unavailable = unavailable; data.at = new Date().toISOString();
  return data;
}
async function materialsFor(env, us, uid, courseId, { force = false } = {}) {
  const key = 'materials:' + courseId;
  if (!force) { const c = await us.get(key, 'json'); if (c && c.data && c.at && Date.now() - Date.parse(c.at) < MAT_TTL_MS) return { ok: true, cached: true, data: c.data }; }
  const saved = await us.get('eclass:jar', 'json');
  if (!saved) return { ok: false, error: 'no_session', reconnect: true };
  const jar = new Jar(saved, 40);
  try {
    const data = await buildMaterials(jar, courseId);
    await saveEclassJar(env, us, uid, jar);
    await us.put(key, JSON.stringify({ at: data.at, data }), { expirationTtl: 1800 });
    return { ok: true, data };
  } catch (e) {
    if (e && e.expired) {
      await dropEclassJar(env, us, uid);
      await setSync(us, { status: 'error', message: 'Your e-class connection ended. Tap "Reconnect e-class" and enter a new code.', eclass: { ok: false, error: 'expired', expired: true } });
      return { ok: false, error: 'expired', reconnect: true };
    }
    return { ok: false, error: 'failed', detail: String(e && e.message || e).slice(0, 120) };
  }
}
const matFile = (data, id) => { for (const w of (data && data.weeks) || []) for (const it of w.items || []) if (String(it.id) === String(id)) return it; return null; };
function publicMaterials(data) {    return { at: data.at, course: data.course, unavailable: data.unavailable || [], weeks: (data.weeks || []).map(w => ({ week: w.week, title: w.title, current: !!w.current, items: w.items.map(it => { const o = { kind: it.kind, name: it.name, ext: it.ext || '', size: it.size || 0, updated: it.updated || '', source: it.source, id: it.id, canDownload: !!it.canDownload }; if (it.openUrl) o.openUrl = it.openUrl; if (it.viewUrl) o.viewUrl = it.viewUrl; if (it.due) o.due = it.due; if (it.lock) o.lock = it.lock; return o; }) })) };
}
const matMsg = (uid, course, id, exp) => 'mat:v1|' + uid + '|' + course + '|' + id + '|' + exp;
// The token travels inside tg.downloadFile / openLink, where no headers can be sent. It is short-lived and bound to uid+file.
export async function signMaterialToken(env, uid, course, id, exp = Date.now() + MAT_TOKEN_MS) {
  return exp + '.' + hex(await hmac(await sessionKey(env), matMsg(uid, course, id, exp)));
}
export async function verifyMaterialToken(env, uid, course, id, t, now = Date.now()) {
  const m = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(String(t || ''));
  if (!m) return { ok: false, why: 'bad_token' };
  const exp = +m[1];
  if (!(exp > now)) return { ok: false, why: 'expired' };
  const want = hex(await hmac(await sessionKey(env), matMsg(uid, course, id, exp)));
  return safeEq(want, m[2]) ? { ok: true } : { ok: false, why: 'bad_token' };
}
function contentDisposition(name) {
  const raw = String(name || 'file').replace(/[\r\n"]/g, '_').slice(0, 180);
  const ascii = raw.replace(/[^\x20-\x7e]/g, '_');
  const star = encodeURIComponent(raw).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${star}`;
}
// Follows up to 5 redirects server-side; only https on canvas / ncloud storage is ever contacted.
async function fetchMaterialStream(jar, rawUrl) {
  let url = rawUrl;
  for (let hop = 0; hop < 5; hop++) {
    let u; try { u = new URL(url); } catch { throw Object.assign(new Error('bad file url'), { blocked: true }); }
    if (u.protocol !== 'https:' || !matHostOk(u.hostname)) throw Object.assign(new Error('host not allowed'), { blocked: true });
    const headers = { accept: '*/*', 'user-agent': 'Mozilla/5.0 (ks-school-app)' };
    const ck = jar.header(url); if (ck) headers.cookie = ck;
    const r = await fetchT(url, { method: 'GET', headers, redirect: 'manual' }, 20000);
    if (r.status >= 300 && r.status < 400) { const loc = r.headers.get('location'); if (!loc) throw new Error('redirect without location'); url = new URL(loc, url).href; continue; }
    if (r.status !== 200) throw Object.assign(new Error('download ' + r.status), { status: r.status });
    return r;
  }
  throw new Error('too many redirects');
}

// ---------- econtents documents (Weekly Learning) ----------
// content.php is a public XML endpoint: it needs no cookies and returns the direct download URI of a document.
// Only these two econtents paths are ever contacted, and only for a document the student tapped. The viewer /em/
// page, lecture items, media_files and everything else are never requested.
const ECONTENTS = 'https://econtents.ks.ac.kr';
const ECONTENT_INFO_PATH = '/viewer/ssplayer/uniplayer_support/content.php';
const ECONTENT_DL_PATH = '/index.php';
const ECONTENT_DL_MODULE = 'xn_media_content2013', ECONTENT_DL_ACT = 'dispXn_media_content2013DownloadWebFile';
const ECONTENT_TTL = 86400;
const MAT_ID_RE = /^(?:\d{1,20}|lx:\d{1,40})$/;
const entDecode = s => String(s || '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const xmlBlock = (xml, tag) => { const m = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)</' + tag + '>', 'i').exec(String(xml || '')); return m ? m[1] : ''; };
const xmlTag = (xml, tag) => entDecode(xmlBlock(xml, tag)).trim();
// The one download URL shape econtents returns: /index.php?module=xn_media_content2013&act=dispXn_media_content2013DownloadWebFile&...
function econtentsDocUrl(raw) {
  let u; try { u = new URL(String(raw || ''), ECONTENTS + '/'); } catch { return ''; }
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'econtents.ks.ac.kr') return '';
  if (u.pathname !== ECONTENT_DL_PATH) return '';
  if (u.searchParams.get('module') !== ECONTENT_DL_MODULE || u.searchParams.get('act') !== ECONTENT_DL_ACT) return '';
  if (!/^\d{1,40}$/.test(String(u.searchParams.get('content_id') || ''))) return '';
  return u.href;
}
// One content.php lookup per content_id per user per day, so a download does not refetch it every time.
async function econtentsDoc(env, us, uid, contentId) {
  const id = String(contentId || '').replace(/\D/g, ''); if (!id) return null;
  const key = 'ect:d:' + id;
  const hit = await us.get(key, 'json'); if (hit && hit.url) return hit;
  let r; try { r = await fetchT(ECONTENTS + ECONTENT_INFO_PATH + '?content_id=' + encodeURIComponent(id), { method: 'GET', headers: { accept: 'text/xml, application/xml, text/html, */*', 'user-agent': 'Mozilla/5.0 (ks-school-app)' }, redirect: 'manual' }, 15000); } catch { return null; }
  if (r.status !== 200) return null;
  const xml = await r.text();
  const url = econtentsDocUrl(xmlTag(xml, 'content_download_uri')); if (!url) return null;
  const author = xmlBlock(xml, 'author');
  const info = { url, title: xmlTag(xml, 'title'), type: xmlTag(xml, 'content_type'), author: xmlTag(author, 'name'), email: xmlTag(author, 'email') };
  await us.put(key, JSON.stringify(info), { expirationTtl: ECONTENT_TTL });
  // Bonus: an @ks.ac.kr author address is the professor's university email. Same name-matched rule as the syllabus
  // source, recorded only while this student's materials are in use — no separate job.
  try {
    if (info.author && /@ks\.ac\.kr$/i.test(info.email)) {
      const row = await getUser(env, uid);
      if (row && row.university_id) await saveProfEmail(env, row.university_id, info.author, info.email, 'econtents');
    }
  } catch { }
  return info;
}
// Streams the document itself. No cookies of any kind are sent to econtents.
async function fetchEcontentsFile(rawUrl) {
  let href = econtentsDocUrl(rawUrl);
  if (!href) throw Object.assign(new Error('econtents url not allowed'), { blocked: true });
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetchT(href, { method: 'GET', headers: { accept: '*/*', 'user-agent': 'Mozilla/5.0 (ks-school-app)' }, redirect: 'manual' }, 30000);
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location'); if (!loc) throw new Error('redirect without location');
      href = econtentsDocUrl(new URL(loc, href).href);
      if (!href) throw Object.assign(new Error('econtents redirect not allowed'), { blocked: true });
      continue;
    }
    if (r.status !== 200) throw Object.assign(new Error('download ' + r.status), { status: r.status });
    return r;
  }
  throw new Error('too many redirects');
}
// Canvas files use the student's own session; a Weekly Learning document uses its public econtents download URI.
async function openMaterial(env, us, uid, f) {
  if (f.source === 'weekly') {
    if (!f.canDownload) throw Object.assign(new Error('not downloadable'), { status: 404 });
    const info = await econtentsDoc(env, us, uid, f.contentId);
    if (!info) throw Object.assign(new Error('content lookup failed'), { status: 502 });
    return fetchEcontentsFile(info.url);
  }
  const saved = await us.get('eclass:jar', 'json');
  if (!saved) throw Object.assign(new Error('no eclass session'), { reconnect: true, status: 409 });
  return fetchMaterialStream(new Jar(saved, 10), f.url);
}

// ---------- private sync (per user) ----------
const SYNC_EVERY_MS = 30 * 60 * 1000;
const SYNC_RETRY_MS = 60 * 1000; // after a FAILED sync Retry opens again after this, not after the full 30 min
const failedRun = now => ({ userRunAt: new Date(now - SYNC_EVERY_MS + SYNC_RETRY_MS).toISOString(), nextAllowedAt: new Date(now + SYNC_RETRY_MS).toISOString() });
// In-isolate single-flight: two overlapping POST /api/sync calls must not both start a portal login.
const syncInFlight = new Set();
const NOTIFY_TYPES = ['grade', 'assignment', 'announcement', 'notice'];
const FLOW_TTL = 3600, STEP_BUDGET = 40, COURSES_PER_STEP = 4, TR_PER_STEP = 24, JAR_TTL = 12 * 3600;
async function saveEclassJar(env, us, uid, jar) { await us.put('eclass:jar', JSON.stringify(jar.toJSON ? jar.toJSON() : jar), { expirationTtl: JAR_TTL }); await touchUser(env, uid, { eclass_until: Date.now() + JAR_TTL * 1000, alive_at: Date.now() }); }
async function dropEclassJar(env, us, uid) { await us.delete('eclass:jar'); await touchUser(env, uid, { eclass_until: null }); }
async function startFlow(us, flow, message) { await us.put('eclass:flow', JSON.stringify({ cursor: 0, tries: 0, ...flow, at: new Date().toISOString() }), { expirationTtl: FLOW_TTL }); await setSync(us, { status: 'eclass_loading', message: message || 'Loading e-class…' }); }

export async function continueEclass(env, us, uid, origin) {
  const flow = await us.get('eclass:flow', 'json'); if (!flow) { const status = (await getState(us)).privateSync.status; return { ok: status === 'ok', done: true, status }; }
  if (await us.get('eclass:flowlock')) return { ok: true, continue: true, busy: true };
  await us.put('eclass:flowlock', '1', { expirationTtl: 60 });
  const save = f => us.put('eclass:flow', JSON.stringify({ ...f, at: new Date().toISOString() }), { expirationTtl: FLOW_TTL });
  const saved = flow.jar ? null : await us.get('eclass:jar', 'json');
  const jar = new Jar(flow.jar || saved || [], STEP_BUDGET); const trail = [];
  const step = flow.stage;
  try {
    if (step === 'verify' || step === 'lms' || step === 'portal') {
      if (step === 'portal') { // the portal session behind the e-class SSO expired: open a fresh one, only with a saved known-good password
        const c = await us.get('cred', 'json'); if (!c || !c.pw) throw Object.assign(new Error('portal session ended; reconnect e-class'), { final: true, reconnect: true });
        const L = await guardedLogin(env, us, uid, c.id, c.pw, { saved: true, jar });
        if (L.busy) { const msg = portalBusyMsg(await userLang(env, uid)); await save({ ...flow, stage: 'portal', jar: jar.toJSON() }); return { ok: false, busy: true, error: 'busy', rateLimited: true, retryAfter: L.retryAfter, message: msg }; }
        if (L.blocked || L.rejected) throw Object.assign(new Error('portal sign-in paused'), { final: true, reconnect: true });
        await save({ ...flow, stage: 'lms', jar: jar.toJSON(), tries: 0 }); await setSync(us, { status: 'eclass_loading', message: 'Connecting e-class…' });
        return { ok: true, continue: true, stage: 'lms' };
      }
      if (step === 'lms') { const h = await lmsHop(jar, m => trail.push(m));
        if (h.portalLost) { if (flow.relogged) throw new Error('portal session keeps dropping'); await save({ ...flow, stage: 'portal', jar: jar.toJSON(), relogged: 1 }); return { ok: true, continue: true, stage: 'portal' }; }
        if (h.otp && flow.second) throw Object.assign(new Error('step lms: Canvas asked for 2FA again after the second code'), { final: true });
        if (h.otp) { await us.put('eclass:pending', JSON.stringify({ ...h.otp, jar: jar.toJSON(), second: true }), { expirationTtl: 600 }); await us.delete('eclass:flow');
          await setSync(us, { status: 'otp_needed', message: 'E-class asks for one more code (Canvas). Enter the next code.', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() }); return { ok: false, again: true }; } }
      if (await canvasAlive(jar)) {
        await saveEclassJar(env, us, uid, jar);
        const pj = await us.get('portal:jar', 'json'); if (pj) { await portalLogout(new Jar(pj, 3)); await us.delete('portal:jar'); }
        await save({ stage: 'courses', cursor: 0, tries: 0 }); await setSync(us, { status: 'eclass_loading', message: 'E-class connected. Loading courses…', eclassConnectedAt: new Date().toISOString() });
        return { ok: true, continue: true, stage: 'courses', connected: true };
      }
      if (step === 'verify') { await save({ ...flow, stage: flow.portalLost ? 'portal' : 'lms', jar: jar.toJSON() }); return { ok: true, continue: true, stage: flow.portalLost ? 'portal' : 'lms' }; }
      throw new Error('Canvas did not open a session');
    }
    if (step === 'courses') { const r = await canvasCourses(jar); await storePrivate(env, us, uid, origin, r.items, TR_PER_STEP);
      await save({ stage: r.courses.length ? 'assign' : 'ann', courses: r.courses, cursor: 0, tries: 0 }); await setSync(us, { status: 'eclass_loading', message: 'Loading assignments…' }); await saveEclassJar(env, us, uid, jar);
      return { ok: true, continue: true, stage: 'assign' }; }
    if (step === 'assign') { const items = []; const errs = flow.errors || []; const part = flow.courses.slice(flow.cursor, flow.cursor + COURSES_PER_STEP);
      const contacts = (await us.get('contacts', 'json')) || [];
      const uniRow = await getUser(env, uid); const uniId = uniRow && uniRow.university_id ? String(uniRow.university_id) : '';
      for (const c of part) {
        try { items.push(...await canvasAssignments(jar, c)); } catch (e) { if (e.expired || e.budget) throw e; errs.push(c.name + ': ' + e.message); }
        let instructors = [];
        try { instructors = await canvasInstructors(jar, c); } catch (e) { if (e.expired) throw e; }
        if (instructors.length) {
          try { attachSyllabusEmails(instructors, await canvasSyllabusEmails(jar, c)); } catch (e) { if (e.expired) throw e; }
          for (const it of instructors) {
            if (!it.email) continue;
            // The student's own saved Contacts address wins and is never copied into the shared directory.
            const hand = contacts.find(x => x && x.email && x.name && sameProfName(x.name, it.professor || it.title));
            if (hand) { it.email = ''; it.emailSource = ''; continue; }
            if (!it.emailSource) it.emailSource = 'eclass-profile';
            if (uniId && staffEmailAllowed(it.email, it.emailSource)) await saveProfEmail(env, uniId, it.professor || it.title, it.email, it.emailSource);
          }
          items.push(...instructors);
        }
      }
      await storePrivate(env, us, uid, origin, items, TR_PER_STEP); const cursor = flow.cursor + part.length;
      await save({ ...flow, stage: cursor >= flow.courses.length ? 'ann' : 'assign', cursor, errors: errs, n: (flow.n || 0) + items.length, tries: 0 });
      await setSync(us, { status: 'eclass_loading', message: `Loading assignments (${cursor}/${flow.courses.length})…` }); return { ok: true, continue: true, stage: 'assign', cursor }; }
    if (step === 'ann') { let items = []; const errs = flow.errors || [];
      try { items = await canvasAnnouncements(jar, flow.courses || []); } catch (e) { if (e.expired || e.budget) throw e; errs.push('announcements: ' + e.message); }
      try { await attachAnnouncementEmails(env, us, uid, items); } catch (e) { if (e.expired) throw e; errs.push('professor emails: ' + e.message); }
      const s = await storePrivate(env, us, uid, origin, items, TR_PER_STEP); await us.delete('eclass:flow');
      await saveEclassJar(env, us, uid, jar);
      const done = new Date().toISOString(); await setSync(us, { status: 'ok', message: errs.length ? 'partial: ' + errs.join('; ').slice(0, 200) : '', lastSynced: done, eclass: { ok: true, items: (flow.n || 0) + items.length, added: s.added, errors: errs, at: done } });
      return { ok: true, done: true, status: 'ok' }; }
    throw new Error('unknown stage ' + step);
  } catch (e) {
    await debugPut(env, us, uid, 'flow', { at: new Date().toISOString(), step, error: String(e.message), trail, n: jar.n });
    if (e.expired && !['verify', 'lms', 'portal'].includes(step)) { await us.delete('eclass:flow'); await dropEclassJar(env, us, uid); await setSync(us, { status: 'error', message: 'Your e-class connection ended. Tap "Reconnect e-class" and enter a new code.', eclass: { ok: false, error: 'expired', expired: true } }); return { ok: false, error: 'expired' }; }
    if (!e.final && (flow.tries || 0) < 2 && (e.budget || /subrequest|timeout|abort/i.test(e.message))) { await save({ ...flow, tries: (flow.tries || 0) + 1 }); return { ok: true, continue: true, retry: true, stage: step }; }
    await us.delete('eclass:flow'); await us.delete('eclass:pending');
    if (e.reconnect) { await setSync(us, { status: 'error', message: 'E-class needs a fresh connection. Tap "Reconnect e-class".', eclass: { ok: false, error: 'reconnect', expired: true } }); return { ok: false, error: 'reconnect' }; }
    if (e.final) { await setSync(us, { status: 'error', message: 'E-class sign-in stopped at step "' + step + '": Canvas still asks for a code after the second one. No more codes are needed now.', eclass: { ok: false, error: String(e.message).slice(0, 150) } }); return { ok: false, error: String(e.message).slice(0, 150) }; }
    await setSync(us, { status: 'error', message: 'E-class could not finish signing in (' + String(e.message).slice(0, 80) + '). Tap "Connect e-class" to try again with a new code.', eclass: { ok: false, error: String(e.message).slice(0, 150) } });
    return { ok: false, error: String(e.message).slice(0, 150) };
  } finally { await us.delete('eclass:flowlock'); }
}

// Portal sync with the student's saved (or just-typed) password. Never prompts for an OTP: e-class refreshes only when a saved session is alive.
export async function runPrivateSync(env, us, uid, origin, source, { force = false, password = '', keep = false } = {}) {
  const st = await getState(us); const ps = st.privateSync; const now = Date.now();
  if (!secretsReady(env)) return { ok: false, status: 'error', error: 'not_configured' };
  const cred = await us.get('cred', 'json');
  // A sealed row we cannot open (e.g. after a key change) must ask for the password again, not look empty.
  if (!cred && us.broken.has('cred')) { await setSync(us, { status: 'needs_password', message: 'Your saved password could not be decrypted after a security key change. Enter it again to keep syncing.' }); return { ok: false, status: 'needs_password', reason: 'undecryptable' }; }
  if (!cred || !cred.id) return { ok: false, status: 'needs_signin' };
  if (ps.status === 'running' && now - Date.parse(ps.lastRunAt || 0) < 3 * 60 * 1000) return { ok: true, status: 'running', skipped: 'already running' };
  if (!force && ps.userRunAt && now - Date.parse(ps.userRunAt) < SYNC_EVERY_MS) return { ok: true, status: ps.status, throttled: true, nextAllowedAt: ps.nextAllowedAt, eclassConnected: !!(await us.get('eclass:jar')) };
  const pw = password || cred.pw || '';
  if (!pw) { await setSync(us, { status: 'needs_password', message: 'Enter your portal password to sync (it is not saved).' }); return { ok: false, status: 'needs_password' }; }
  const runKey = String(uid);
  if (syncInFlight.has(runKey)) return { ok: true, status: 'running', skipped: 'already running' };
  syncInFlight.add(runKey);
  try {
  const startedAt = new Date(now).toISOString();
  await setSync(us, { status: 'running', lastRunAt: startedAt, requestedAt: startedAt, message: 'via ' + source, userRunAt: startedAt, nextAllowedAt: new Date(now + SYNC_EVERY_MS).toISOString() });
  const old = await us.get('portal:jar', 'json'); if (old) { await portalLogout(new Jar(old, 3)); await us.delete('portal:jar'); }
  let L;
  try { L = await guardedLogin(env, us, uid, cred.id, pw, { saved: !password }); }
  catch (e) { await setSync(us, { status: 'error', portal: { ok: false, at: startedAt, error: String(e.message).slice(0, 200) }, message: portalReason(e.message), ...failedRun(Date.now()) }); return { ok: false, status: 'error', error: String(e.message).slice(0, 200) }; }
  if (L.blocked) { const g = L.guard; await setSync(us, { status: 'login_blocked', userRunAt: ps.userRunAt || null, message: L.savedRejected ? 'Your saved password was rejected before. Sign in again with your current password.' : 'Sign-in is paused until ' + new Date(g.until).toISOString() + ' to protect your account.' }); return { ...blockedResp(g.until > now ? g : { ...g, until: now }), savedRejected: !!L.savedRejected }; }
  if (L.busy) {
    const msg = portalBusyMsg(await userLang(env, uid));
    await setSync(us, { status: 'error', message: msg, portal: { ok: false, at: startedAt, error: 'rate_limited' }, ...failedRun(Date.now()) });
    return { ok: false, status: 'busy', error: 'busy', rateLimited: true, retryAfter: L.retryAfter, message: msg };
  }
  if (L.rejected) { await setSync(us, { status: 'login_blocked', portal: { ok: false, at: startedAt, error: 'login rejected' }, ...failedRun(Date.now()), message: L.guard.hard ? HARD_MSG : REJECT_MSG + ' Sign in again with your current password.' }); return { ...blockedResp(L.guard), error: 'wrong' }; }
  // ONE consent flag ("Stay signed in"): on keeps the password, off stores only the student ID and removes any copy.
  if (password) await us.put('cred', JSON.stringify(keep ? { id: cred.id, pw: password } : { id: cred.id }));
  const portal = await scrapePortalJar(L.jar, L.menu);
  await debugPut(env, us, uid, 'portal', { at: startedAt, shapes: portal.shapes, errors: portal.errors });
  await savePortalProfile(us, portal.profile);
  const sp = await storePrivate(env, us, uid, origin, portal.items);
  const result = { source, portal: { ok: true, at: startedAt, items: portal.items.length, added: sp.added, errors: portal.errors }, eclass: null };
  let status = 'ok', message = '';
  try {
    const saved = await us.get('eclass:jar', 'json');
    if (saved && await canvasAlive(new Jar(saved, 3))) { status = 'eclass_loading'; result.eclass = { ok: true, continue: true }; }
    else { if (saved) await dropEclassJar(env, us, uid); result.eclass = { ok: false, ...(saved || ps.eclassConnectedAt ? { expired: true } : { not_connected: true }) }; }
  } catch (e) { result.eclass = { ok: false, error: String(e.message).slice(0, 200) }; }
  if (result.eclass.ok) await portalLogout(L.jar); else await us.put('portal:jar', JSON.stringify(L.jar.toJSON()), { expirationTtl: 900 }); // e-class (re)connect can reuse this sign-in
  if (status === 'ok' && portal.errors.length) message = 'partial: ' + portal.errors.join('; ').slice(0, 200);
  const done = new Date().toISOString();
  if (status === 'eclass_loading') { await us.put('eclass:flow', JSON.stringify({ stage: 'courses', cursor: 0, tries: 0, at: done }), { expirationTtl: FLOW_TTL }); message = 'Loading e-class…'; }
  await setSync(us, { status, message, lastSynced: done, portal: result.portal, ...(status === 'eclass_loading' ? {} : { eclass: { ...result.eclass, at: done } }) });
  return { ok: true, status, ...result, ...(status === 'eclass_loading' ? { continue: true } : {}) };
  } finally { syncInFlight.delete(runKey); }
}

// One-time e-class connection: SSO from the student's portal session to e-class; if e-class asks for Google Authenticator,
// the student types the code in the app. The app never sees, stores or generates OTP secrets.
export async function eclassConnect(env, us, uid, origin, { password = '' } = {}) {
  if (!secretsReady(env)) return { ok: false, status: 'error', error: 'not_configured' };
  const cred = await us.get('cred', 'json');
  if (!cred && us.broken.has('cred')) { await setSync(us, { status: 'needs_password', message: 'Your saved password could not be decrypted after a security key change. Enter it again to connect e-class.' }); return { ok: false, status: 'needs_password', reason: 'undecryptable' }; }
  if (!cred || !cred.id) return { ok: false, status: 'needs_signin' };
  const st = await getState(us); const ps = st.privateSync; const now = Date.now();
  if (ps.status === 'otp_needed' && Date.parse(ps.otpExpiresAt || 0) > now && await us.get('eclass:pending')) return { ok: true, status: 'otp_needed', otpExpiresAt: ps.otpExpiresAt };
  if (await us.get('eclass:flow')) return { ok: true, status: 'eclass_loading', continue: true };
  // If there is no reusable portal session, a password is required. Ask for it before starting the 2-minute connect window,
  // so a student typing the password on the prompt is not immediately throttled.
  const pj0 = await us.get('portal:jar', 'json');
  if (!pj0 && !password && !cred.pw) return { ok: false, status: 'needs_password' };
  const last = +(await us.get('eclass:connectAt') || 0);
  if (now - last < 120e3) return { ok: false, throttled: true, retryAt: new Date(last + 120e3).toISOString() };
  await us.put('eclass:connectAt', String(now), { expirationTtl: 600 });
  let s = null, jar = null;
  const pj = pj0;
  if (pj) { jar = new Jar(pj, 45); try { s = await eclassStart(jar); } catch { await portalLogout(jar); await us.delete('portal:jar'); s = null; } }
  if (!s) {
    const pw = password || cred.pw; if (!pw) return { ok: false, status: 'needs_password' };
    let L; try { L = await guardedLogin(env, us, uid, cred.id, pw, { saved: !password }); } catch (e) { return { ok: false, status: 'error', error: portalReason(e.message) }; }
    if (L.blocked) return { ...blockedResp(L.guard.until > now ? L.guard : { ...L.guard, until: now }), savedRejected: !!L.savedRejected };
    if (L.busy) { const msg = portalBusyMsg(await userLang(env, uid)); await setSync(us, { status: 'error', message: msg }); return { ok: false, status: 'busy', error: 'busy', rateLimited: true, retryAfter: L.retryAfter, message: msg }; }
    if (L.rejected) return { ...blockedResp(L.guard), error: 'wrong', message: REJECT_MSG };
    jar = L.jar;
    try { s = await eclassStart(jar); } catch (e) { await portalLogout(jar); await setSync(us, { status: 'error', message: 'E-class did not open (' + String(e.message).slice(0, 80) + '). Try again later.' }); return { ok: false, status: 'error', error: String(e.message).slice(0, 150) }; }
  }
  if (s.otp) {
    await us.put('eclass:pending', JSON.stringify({ ...s.pending, wrong: 0 }), { expirationTtl: 600 });
    await us.put('portal:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 900 }); // keep the SSO session alive while the code is typed
    const otpExpiresAt = new Date(Date.now() + 590e3).toISOString();
    await setSync(us, { status: 'otp_needed', message: 'Enter the 6-digit Google Authenticator code for e-class', otpExpiresAt });
    return { ok: true, status: 'otp_needed', otpExpiresAt };
  }
  await saveEclassJar(env, us, uid, jar); await us.put('eclass:flow', JSON.stringify({ stage: 'courses', cursor: 0, tries: 0, at: new Date().toISOString() }), { expirationTtl: FLOW_TTL });
  await setSync(us, { status: 'eclass_loading', message: 'E-class connected. Loading courses…', eclassConnectedAt: new Date().toISOString() });
  return { ok: true, status: 'eclass_loading', continue: true };
}

// Keep a student's Canvas session warm: one light authenticated GET; on success re-save the refreshed cookies.
export async function eclassKeepAlive(env, us, uid, origin = DEFAULT_ORIGIN) {
  const saved = await us.get('eclass:jar', 'json'); if (!saved) { await touchUser(env, uid, { eclass_until: null }); return { ok: false, reason: 'no session' }; }
  const jar = new Jar(saved, 3);
  try { const r = await ksReq(jar, 'https://canvas.ks.ac.kr/api/v1/users/self', { headers: { accept: 'application/json' }, timeout: 15000 });
    if (r.status === 200) { await saveEclassJar(env, us, uid, jar); return { ok: true }; }
    if (r.status === 401 || (r.status >= 300 && r.status < 400)) {
      await dropEclassJar(env, us, uid); const st = await setSync(us, { eclass: { ok: false, expired: true, at: new Date().toISOString() } });
      if (!st.paused && st.alerts.eclass !== false) await tg(env, 'sendMessage', { chat_id: Number(uid), text: '📚 Your e-class connection ended. Open the app and tap "Reconnect e-class" (one Authenticator code).', reply_markup: { inline_keyboard: [[{ text: '🔗 Reconnect e-class', web_app: { url: origin + '/?connect=eclass' } }]] } });
      return { ok: false, reason: 'expired ' + r.status };
    }
    await touchUser(env, uid, { alive_at: Date.now() }); return { ok: false, reason: 'status ' + r.status };
  } catch (e) { await touchUser(env, uid, { alive_at: Date.now() }); return { ok: false, reason: e.message }; }
}

const OTP_MAX_WRONG = 3;
export async function submitOtp(env, us, uid, origin, code) {
  const pending = await us.get('eclass:pending', 'json');
  if (!pending) return { ok: false, error: 'This code request has expired. Tap "Connect e-class" for a new one.' };
  const trail = []; const jar0 = pending.jar; let r;
  try { r = await eclassSubmitOtp({ ...pending, jar: jar0 }, code, m => trail.push(m), STEP_BUDGET); }
  catch (e) {
    const accepted = trail.some(t => /^otp 20[04]/.test(t)); await debugPut(env, us, uid, 'otp', { at: new Date().toISOString(), error: e.message, accepted, trail });
    if (!accepted) return { ok: false, error: 'E-class did not answer. Try the next code in a moment.' };
    await us.delete('eclass:pending'); await startFlow(us, { stage: 'verify', jar: e.jar || jar0, portalLost: false, second: !!pending.second }, 'Code accepted. Connecting e-class…');
    return { ok: true, continue: true };
  }
  if (!r.ok) {
    if (r.wrong) { const wrong = (pending.wrong || 0) + 1;
      if (wrong >= OTP_MAX_WRONG) { await us.delete('eclass:pending'); await setSync(us, { status: 'error', message: 'Three codes were not accepted, so the app stopped asking (protects your e-class account). Check the Authenticator entry for Kyungsung e-class, then tap Connect again later.' }); return { ok: false, wrong: true, stopped: true, error: 'Three codes were not accepted. Connection stopped for safety.' }; }
      await us.put('eclass:pending', JSON.stringify({ ...pending, wrong }), { expirationTtl: 600 }); }
    return { ok: false, wrong: !!r.wrong, left: r.wrong ? OTP_MAX_WRONG - (pending.wrong || 0) - 1 : undefined, error: r.wrong ? 'Wrong or already-used code. Wait for the next code and enter it.' : 'E-class did not accept the code step (' + r.status + '). Try the next code.' };
  }
  await us.delete('eclass:pending');
  if (r.again) {
    if (pending.second) { await setSync(us, { status: 'error', message: 'E-class sign-in stopped: Canvas still asks for a code after the second one. No more codes are needed now.' }); return { ok: false, error: 'e-class asked for a code again; stopped' }; }
    await us.put('eclass:pending', JSON.stringify({ ...r.again, second: true, wrong: 0 }), { expirationTtl: 600 });
    await setSync(us, { status: 'otp_needed', message: 'E-class asks for one more code (Canvas). Enter the next code.', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() });
    return { ok: false, again: true, error: 'Code accepted. E-class asks for one more code: wait for the next code and enter it.' };
  }
  await startFlow(us, { stage: 'verify', jar: r.jar.toJSON(), portalLost: !!r.portalLost, second: !!pending.second }, 'Code accepted. Connecting e-class…');
  return { ok: true, continue: true };
}

// ---------- cron ----------
export async function cronTick(env, origin, now = Date.now()) {
  const slot = Math.floor(now / 300e3) % 3; const order = [['flow', 'outbox', 'alive'], ['outbox', 'alive', 'flow'], ['alive', 'flow', 'outbox']][slot];
  for (const job of order) {
    if (job === 'flow') { const [u] = await listFlowUsers(env, 1); if (u) return { job, uid: u, ...(await continueEclass(env, new UserStore(env, u), u, origin)) }; }
    if (job === 'outbox') { const r = await drainOutbox(env, origin, 20); if (r.taken) return { job, ...r }; }
    if (job === 'alive') { const ids = await listUsers(env, { eclassDue: true, olderThan: now - 55 * 60e3, limit: 10 }); if (ids.length) { const out = []; for (const u of ids) out.push((await eclassKeepAlive(env, new UserStore(env, u), u, origin)).ok); return { job, n: ids.length, ok: out.filter(Boolean).length }; } }
  }
  return { job: 'idle' };
}

// Retention: an account with no activity for six months is erased by the daily cron, exactly like a manual delete.
const RETENTION_MS = 180 * 864e5;
export async function retireInactive(env, now = Date.now(), limit = 5) {
  const ids = await listInactiveUsers(env, now - RETENTION_MS, limit); let deleted = 0;
  for (const uid of ids) { try { await wipeUser(env, uid); deleted++; } catch (e) { console.warn('retention: could not erase an inactive account:', String(e.message).slice(0, 80)); } }
  return { candidates: ids.length, deleted };
}

// ---------- owner migration (permanently disabled) ----------
// The one-time single-owner KV import already ran. Re-running it would pre-create the
// owner's account from leftover KV and skip the new-user flow. OWNER_UID stays set for
// admin/debug only and must not auto-import or pre-create anything.
export async function migrateOwner(env) {
  return { ok: true, disabled: true, already: true };
}

const handler = {
  async scheduled(ev, env, ctx) {
    const origin = env.APP_ORIGIN || DEFAULT_ORIGIN;
    // waitUntil rejects are unhandled rejections in the isolate; catch every cron path and log one safe line.
    const cronFailed = e => { console.error('cron failed:', String(e && e.message || e).slice(0, 160)); try { captureError(e, { where: 'cron', cron: String(ev.cron || '') }, ctx); } catch {} };
    if (ev.cron === '*/5 * * * *') { ctx.waitUntil(cronTick(env, origin).catch(cronFailed)); return; }
    ctx.waitUntil((async () => { await checkBoards(env, origin); await purgeExpired(env); await retireInactive(env); })().catch(cronFailed));
  },

  async fetch(req, env, ctx) {
    const url = new URL(req.url); const p = url.pathname; const origin = url.origin;
    try {
      if (req.method === 'GET' && (p === '/i' || p.startsWith('/i/'))) return inviteOgPage(env, origin, p.slice(3));
      // ---- machine endpoints (token auth) ----
      if (p === '/push' && req.method === 'POST') { // public campus items from n8n (never private tabs)
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const b = await req.json().catch(() => ({})); const bd = await getBoard(env);
        const added = await ingest(env, null, Array.isArray(b.items) ? b.items : [], false);
        bd.lastCheck = clean(b.lastCheck, 60) || new Date().toISOString(); if (added.length) bd.lastNewAt = bd.lastCheck;
        if (b.error) bd.lastError = clean(b.error, 300); else delete bd.lastError;
        await putBoard(env, bd);
        const queued = b.notify === false ? 0 : await publicAdded(env, origin, added);
        return json({ ok: true, added: added.length, queued });
      }
      if ((p === '/tg/webhook' || p === '/tg/legacy') && req.method === 'POST') {
        if (!env.TG_WEBHOOK_SECRET || !safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', env.TG_WEBHOOK_SECRET)) return new Response('no', { status: 401 });
        const u = await req.json().catch(() => ({})); const m = u.message;
        if (m && m.chat && m.chat.type === 'private' && m.from) {
          if (p === '/tg/legacy') await handleLegacyStart(env, origin, m);
          else await handleNewStart(env, origin, m);
        }
        return new Response('ok');
      }
      if (p === '/n8n/state' && req.method === 'GET') { if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401); return json(await getBoard(env)); }
      if (p === '/admin/check' && req.method === 'POST') { if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401); return json(await checkBoards(env, origin)); }
      if (p === '/admin/migrate-owner' && req.method === 'POST') { if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401); return json(await migrateOwner(env)); }
      if (p === '/admin/reset-login' && req.method === 'POST') { // operator only: clears the 3-strike stop for one student ID
        const denied = operatorDenied(req, env); if (denied) return denied;
        const b = await req.json().catch(() => ({})); const id = String(b.sid || b.id || '').trim();
        if (!/^[A-Za-z0-9]{4,20}$/.test(id)) return json({ error: 'bad student id' }, 400);
        if (!secretsReady(env)) return json({ ok: false, error: 'not_configured' }, 503);
        await setGuard(env, await sidHash(env, id), null);
        return json({ ok: true, reset: true });
      }
      if (p === '/admin/debug' && req.method === 'GET') { // the owner's own debug rows only; other students' page dumps are never stored
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN) || !validUid(env.OWNER_UID)) return json({ error: 'unauthorized' }, 401);
        const us = new UserStore(env, env.OWNER_UID); const o = {}; for (const k of ['login', 'portal', 'flow', 'otp']) o[k] = await us.get('debug:' + k, 'json'); return json(o);
      }
      if (p === '/admin/waitlist' && req.method === 'GET') { // counts per school only — never Telegram user ids
        if (!(bearer(req, env.PUSH_TOKEN) || bearer(req, env.PRIVATE_PUSH_TOKEN))) return json({ error: 'unauthorized' }, 401);
        return json(await waitlistCounts(env));
      }
      if (p === '/admin/metrics' && req.method === 'GET') { // anonymous per-day screen counts; no user ids exist in this data
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        return json(await readCounts(env, url.searchParams.get('days')));
      }
      if (p === '/admin/setup' && req.method === 'POST') {
        const denied = operatorDenied(req, env); if (denied) return denied;
        const appOrigin = env.APP_ORIGIN || origin;
        const menu = await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open app 📲', web_app: { url: appOrigin + '/' } } });
        const cmds = await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Open the school app' }, { command: 'delete', description: 'Delete my account & data' }] });
        const hook = env.TG_WEBHOOK_SECRET ? await tg(env, 'setWebhook', { url: appOrigin + '/tg/webhook', secret_token: env.TG_WEBHOOK_SECRET, allowed_updates: ['message'] }) : { ok: false, description: 'no TG_WEBHOOK_SECRET' };
        if (env.KV) try { await env.KV.delete('bot:profile:v2'); await env.KV.delete('bot:profile:v1'); } catch {}
        botProfileOk = false;
        const profile = await ensureBotProfile(env, appOrigin, { photo: true });
        const legacy = await setupLegacyBot(env, appOrigin);
        const profileErrs = Object.values(profile).filter(v => v && typeof v === 'object' && v.ok === false).map(v => v.description).filter(Boolean);
        const stickers = profile.stickers || {};
        return json({ menu: menu.ok, commands: cmds.ok, webhook: hook.ok, bot: profile.username, photo: !!(profile.photo && profile.photo.ok), stickers: { ok: !!stickers.ok, name: stickers.name || '', url: stickers.ok ? STICKER_SET_URL : '', count: stickers.count || 0 }, legacy: legacy && legacy.ok, errs: [menu.description, cmds.description, hook.description, ...(legacy && legacy.description ? [legacy.description] : []), ...(stickers.ok ? [] : [stickers.description].filter(Boolean)), ...profileErrs].filter(Boolean) });
      }

      // ---- signed material link: no initData/session headers (tg.downloadFile, openLink). The token binds uid+course+file.
      if (p === '/private/file' && req.method === 'GET') {
        const course = String(url.searchParams.get('course') || ''), id = String(url.searchParams.get('id') || '');
        const u = String(url.searchParams.get('u') || ''), t = url.searchParams.get('t') || '';
        if (!/^\d{1,20}$/.test(course) || !MAT_ID_RE.test(id) || !validUid(u)) return json({ error: 'forbidden' }, 403);
        let vt; try { vt = await verifyMaterialToken(env, u, course, id, t); } catch { return json({ error: 'not_configured' }, 503); }
        if (!vt.ok) return json({ error: 'forbidden', why: vt.why }, 403);
        const us = new UserStore(env, u);
        let m; try { m = await materialsFor(env, us, u, course, {}); } catch { return json({ error: 'not_configured' }, 503); }
        if (!m.ok) return json({ ok: false, error: m.error, reconnect: !!m.reconnect }, 409);
        const f = matFile(m.data, id);
        if (!f || !f.canDownload) return json({ error: 'not_found' }, 404); // lecture/attendance items never download
        try {
          const r = await openMaterial(env, us, u, f);
          const h = new Headers();
          h.set('content-type', r.headers.get('content-type') || 'application/octet-stream');
          h.set('content-disposition', contentDisposition(f.name));
          h.set('cache-control', 'private, no-store');
          h.set('x-content-type-options', 'nosniff');
          return new Response(r.body, { status: 200, headers: h });
        } catch (e) {
          if (e && e.blocked) return json({ error: 'upstream_not_allowed' }, 400);
          if (e && e.reconnect) return json({ ok: false, error: 'no_session', reconnect: true }, 409);
          return json({ error: 'download_failed' }, 502);
        }
      }
      // ---- mini app API: Telegram initData identifies the user; nothing here can name another user ----
      if (p.startsWith('/api/') || p.startsWith('/private/')) {
        const v = await verifyInitDataEnv(req.headers.get('x-init-data'), env);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        // Anonymous screen counter: counts are never tied to a user. The verified uid is used only for a flood limit and is not stored.
        if (p === '/api/metric' && req.method === 'POST') {
          if (!metricAllowed(v.user.id)) return json({ ok: true, recorded: 0, limited: true });
          return json(await recordCounts(env, await req.json().catch(() => ({}))));
        }
        const uid = String(v.user.id); const us = new UserStore(env, uid);
        // One batched read of the rows this route needs, before the handler touches them one by one.
        { const pf = ['bot:new_started', 'auth:epoch'];
          if (p === '/api/me' && req.method === 'GET') pf.push('consent', 'profile', 'applock');
          else if (p === '/api/feed' && req.method === 'GET') { pf.push('state', 'cred', 'eclass:jar', 'profile', 'invite:prompted', aiDay().key); for (const t of TABS) if (storeFor(env, us, t) === us) pf.push('items:' + t); }
          await us.prefetch(pf); }
        if (v.bot === 'new') try { await markNewBotStarted(us); } catch {}
        // endpoints that work before sign-in
        if (p === '/api/login/status' && req.method === 'GET') {
          const busyRaw = await us.get('login:busy');
          const until = readLoginBusyUntil(busyRaw);
          const ss = await checkSession(env, us, req.headers.get('x-session'), uid);
          return json({ busy: !!busyRaw, retryAt: until ? new Date(until).toISOString() : null, retryAfter: until ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : 0, signedIn: ss.ok });
        }
        if (p === '/api/me' && req.method === 'GET') {
          const [c, ss, me, row, waitlist] = await Promise.all([
            us.get('consent', 'json'), checkSession(env, us, req.headers.get('x-session'), uid),
            readDisplayProfile(us, v.user.first_name), getUser(env, uid), userWaitlist(env, uid),
          ]);
          let lang = langFromRow(row);
          if (!lang) { lang = telegramLang(v.user); try { await setUserLang(env, uid, lang); } catch {} }
          const university = universityFromRow(row);
          const applock = ss.ok ? publicApplock(await us.get('applock', 'json')) : { enabled: false, bio: false };
          return json({ consent: !!(c && c.v === CONSENT_VERSION), consentVersion: CONSENT_VERSION, signedIn: ss.ok, configured: !!env.CRED_KEY, me, lang, university, waitlist, applock });
        }
        if (p === '/api/lang' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          return json(await setUserLang(env, uid, b.lang || b.language || ''));
        }
        if (p === '/api/university' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const r = await setUserUniversity(env, uid, b.id || b.university_id);
          return json(r, r.ok ? 200 : (r.error === 'unknown' ? 404 : 400));
        }
        if (p === '/api/university/notify' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const r = await addWaitlist(env, uid, b.id || b.university_id);
          return json(r, r.ok ? 200 : (r.error === 'unknown' ? 404 : 400));
        }
        if (p === '/api/universities' && req.method === 'GET') {
          return json(catalog());
        }
        if (p === '/api/invite' && req.method === 'GET') {
          return json({ ...(await invitePayload(env, uid, origin)), prompted: !!(await us.get('invite:prompted')) });
        }
        if (p === '/api/invite/prompted' && req.method === 'POST') {
          await us.put('invite:prompted', JSON.stringify({ at: new Date().toISOString() }));
          return json({ ok: true });
        }
        if (p === '/api/invite/claim' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const ss = await checkSession(env, us, req.headers.get('x-session'), uid);
          const r = await claimReferral(env, uid, b.code || b.ref || b.start_param || '', { signedIn: ss.ok });
          return json(r);
        }
        if (p === '/api/consent' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          if (b.accept !== true || b.version !== CONSENT_VERSION) return json({ ok: false, error: 'consent must be accepted for version ' + CONSENT_VERSION }, 400);
          await us.put('consent', JSON.stringify({ v: CONSENT_VERSION, at: new Date().toISOString() })); await touchUser(env, uid);
          return json({ ok: true });
        }
        if (p === '/api/login' && req.method === 'POST') return handleLogin(req, env, uid, origin);
        if (p === '/api/account/delete' && req.method === 'POST') { // works signed out, but only with a FRESH Telegram proof (<= 10 min)
          const fresh = await verifyInitDataEnv(req.headers.get('x-init-data'), env, 600);
          if (!fresh.ok) return json({ ok: false, error: 'stale', message: 'For your safety, reopen the app from Telegram and delete within 10 minutes.' }, 403);
          const b = await req.json().catch(() => ({})); if (b.confirm !== 'DELETE') return json({ ok: false, error: 'confirm with "DELETE"' }, 400);
          await wipeUser(env, uid); return json({ ok: true, deleted: true });
        }
        const ss = await checkSession(env, us, req.headers.get('x-session'), uid);
        if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401);
        ctx.waitUntil && ctx.waitUntil(touchUser(env, uid).catch(() => {}));
        if (p === '/api/logout' && req.method === 'POST') {
          await us.put('auth:epoch', String(Date.now()));
          const c = await us.get('cred', 'json'); if (c) await us.put('cred', JSON.stringify({ id: c.id }));
          const pj = await us.get('portal:jar', 'json'); if (pj) { await portalLogout(new Jar(pj, 3)); await us.delete('portal:jar'); }
          for (const k of ['eclass:pending', 'eclass:flow']) await us.delete(k); await dropEclassJar(env, us, uid);
          return json({ ok: true });
        }
        if (p === '/api/applock' && req.method === 'GET') return json(publicApplock(await us.get('applock', 'json')));
        if (p === '/api/applock' && req.method === 'POST') {
          const r = await handleApplockSet(env, us, uid, await req.json().catch(() => ({})));
          return json(r.body, r.status);
        }
        if (p === '/api/applock/disable' && req.method === 'POST') {
          const r = await handleApplockDisable(env, us, uid, await req.json().catch(() => ({})));
          return json(r.body, r.status);
        }
        if (p === '/api/applock/unlock' && req.method === 'POST') {
          const r = await handleApplockUnlock(env, us, uid, await req.json().catch(() => ({})));
          return json(r.body, r.status);
        }
        if (p === '/api/applock/bio' && req.method === 'POST') {
          const r = await handleApplockBio(env, us, await req.json().catch(() => ({})));
          return json(r.body, r.status);
        }
        if (p === '/api/account' && req.method === 'GET') {
          const c = (await us.get('cred', 'json')) || {}; const con = (await us.get('consent', 'json')) || {}; const st = await getState(us); const u = (await getUser(env, uid)) || {};
          const me = await readDisplayProfile(us, v.user.first_name);
          return json({ studentId: maskId(c.id), name: me.name, name_en: me.name_en, name_ko: me.name_ko, savedPassword: !!c.pw && !us.broken.has('cred'), needsPassword: us.broken.has('cred'), eclass: { connected: !!(await us.get('eclass:jar')), connectedAt: st.privateSync.eclassConnectedAt || null, until: u.eclass_until ? new Date(u.eclass_until).toISOString() : null }, consentAt: con.at || null, sessionExp: new Date(ss.exp).toISOString() });
        }
        if (p === '/api/account/forget-password' && req.method === 'POST') { const c = await us.get('cred', 'json'); if (c) await us.put('cred', JSON.stringify({ id: c.id })); return json({ ok: true, savedPassword: false }); }
        if (p === '/api/eclass/disconnect' && req.method === 'POST') { for (const k of ['eclass:pending', 'eclass:flow']) await us.delete(k); await dropEclassJar(env, us, uid); await setSync(us, { eclass: { ok: false, not_connected: true }, eclassConnectedAt: null }); return json({ ok: true }); }
        if (p === '/api/feed' && req.method === 'GET') {
          const [state, board, ...lists] = await Promise.all([getState(us), getBoard(env), ...TABS.map(t => getItems(storeFor(env, us, t), t))]);
          const items = {}; TABS.forEach((t, i) => (items[t] = lists[i]));
          const known = await annotateDirectoryEmails(env, uid, [...(items.eclass || []), ...(items.portal || [])]);
          const [cred, jar, prof, invite] = await Promise.all([us.get('cred', 'json'), us.get('eclass:jar'), readDisplayProfile(us, v.user.first_name), invitePayload(env, uid, origin, { lang: known.lang })]);
          const c = cred || {}; const ps = state.privateSync;
          const due = (!ps.userRunAt || Date.now() - Date.parse(ps.userRunAt) >= SYNC_EVERY_MS) && ps.status !== 'login_blocked';
          const connected = !!jar;
          const me = { ...prof, studentId: maskId(c.id) };
          const aiD = aiDay(); const aiUsed = +(await us.get(aiD.key) || 0);
          return json({ state: { ...state, lastCheck: board.lastCheck || null, lastNewAt: board.lastNewAt || null, lastError: board.lastError }, items, me, invite: { code: invite.code, link: invite.link, pretty: invite.pretty, startapp: invite.startapp, shareText: invite.shareText, preparedId: invite.preparedId || "", joined: invite.joined, signedIn: invite.signedIn, badge: invite.badge, badgeId: invite.badgeId, next: invite.next, earned: invite.earned, prompted: !!(await us.get('invite:prompted')) }, n8n: !!env.N8N_CHECK_URL, sync: { due: !!due, everyMin: 30, passwordSet: !!c.pw && !us.broken.has('cred'), passwordSaved: !!c.pw && !us.broken.has('cred'), needsPassword: us.broken.has('cred') }, eclass: { connected, expired: !connected && !!((ps.eclass || {}).expired), aiConfigured: !!String(env.ECLASS_AI_PREFIXES || '').trim(), ai: { limit: AI_DAY_LIMIT, used: aiUsed, left: Math.max(0, AI_DAY_LIMIT - aiUsed), resetAt: aiD.resetAt } } });
        }
        if (p === '/api/state' && req.method === 'POST') {
          const b = await req.json().catch(() => ({})); const st = await getState(us);
          if (typeof b.paused === 'boolean') st.paused = b.paused;
          if (b.alerts && typeof b.alerts === 'object') for (const t of TABS) if (typeof b.alerts[t] === 'boolean') st.alerts[t] = b.alerts[t];
          await putState(us, st); await touchUser(env, uid, { prefs: { paused: st.paused, alerts: st.alerts } }); return json({ ok: true, state: st });
        }
        if (p === '/api/check' && req.method === 'POST') { // campus boards are shared: at most one check per 2 min for everyone
          const bd = await getBoard(env);
          if (Date.now() - (bd.lastPublicTrigger || 0) < 120000) return json({ ok: true, throttled: true });
          bd.lastPublicTrigger = Date.now(); await putBoard(env, bd);
          const res = await checkBoards(env, origin);
          if (env.N8N_CHECK_URL) ctx.waitUntil(fetchT(env.N8N_CHECK_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-ks-token': env.N8N_WEBHOOK_TOKEN || '' }, body: '{"source":"app"}' }, 8000).catch(() => {}));
          return json({ ok: true, ...res });
        }
        if (p === '/api/contacts') {
          if (req.method === 'GET') {
            const list = (await us.get('contacts', 'json')) || [];
            const missing = list.filter(c => c && c.name && !c.email).map(c => c.name);
            const dir = missing.length ? await lookupProfEmails(env, uid, missing) : { emails: new Map() };
            const contacts = list.map(c => {
              if (!c || c.email) return c;
              const email = dir.emails.get(profNameKey(c.name));
              return email ? { ...c, email, emailSource: 'directory' } : c;
            });
            return json({ contacts });
          }
          if (req.method === 'POST') {
            const b = await req.json().catch(() => ({}));
            const list = (Array.isArray(b.contacts) ? b.contacts : []).slice(0, 50).map(c => ({ id: clean(c && c.id, 40) || crypto.randomUUID().slice(0, 8), name: clean(c && c.name, 80), email: clean(c && c.email, 120), role: clean(c && c.role, 80), course: clean(c && c.course, 120), phone: clean(c && c.phone, 40) }))
              .filter(c => c.name && (!c.email || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email)));
            await us.put('contacts', JSON.stringify(list)); return json({ ok: true, contacts: list });
          }
        }
        if (p === '/api/sync' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const r = await runPrivateSync(env, us, uid, origin, 'app', { password: typeof b.password === 'string' ? b.password.slice(0, 128) : '', keep: b.keep === true });
          return json({ ...r, privateSync: (await getState(us)).privateSync });
        }
        if (p === '/api/eclass/connect' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const r = await eclassConnect(env, us, uid, origin, { password: typeof b.password === 'string' ? b.password.slice(0, 128) : '' });
          return json({ ...r, privateSync: (await getState(us)).privateSync });
        }
        if (p === '/api/sync/continue' && req.method === 'POST') return json({ ...(await continueEclass(env, us, uid, origin)), privateSync: (await getState(us)).privateSync });
        if ((p === '/api/otp' || p === '/private/otp') && req.method === 'POST') {
          const b = await req.json().catch(() => ({})); const code = String(b.code || '').replace(/\s/g, '');
          if (!/^\d{6}$/.test(code)) return json({ ok: false, error: 'code must be 6 digits' }, 400);
          return json(await submitOtp(env, us, uid, origin, code));
        }
        if (p === '/private/materials' && req.method === 'GET') {
          const course = String(url.searchParams.get('course') || '').trim();
          if (!course) { // no course -> the student's own course list with Canvas ids
            const saved = await us.get('eclass:jar', 'json');
            if (!saved) return json({ ok: false, error: 'no_session', reconnect: true }, 409);
            try { const r = await canvasCourses(new Jar(saved, 10)); return json({ ok: true, courses: r.courses }); }
            catch (e) {
              if (e && e.expired) {
                await dropEclassJar(env, us, uid);
                await setSync(us, { status: 'error', message: 'Your e-class connection ended. Tap "Reconnect e-class" and enter a new code.', eclass: { ok: false, error: 'expired', expired: true } });
                return json({ ok: false, error: 'expired', reconnect: true }, 409);
              }
              return json({ ok: false, error: 'failed' }, 502);
            }
          }
          if (!/^\d{1,20}$/.test(course)) return json({ ok: false, error: 'bad_course' }, 400);
          const m = await materialsFor(env, us, uid, course, { force: url.searchParams.get('refresh') === '1' });
          if (!m.ok) return json({ ok: false, error: m.error, reconnect: !!m.reconnect }, m.error === 'failed' ? 502 : 409);
          const out = publicMaterials(m.data); out.cached = !!m.cached;
          for (const w of out.weeks) for (const it of w.items) if (it.canDownload) it.openUrl = origin + '/private/file?course=' + course + '&id=' + encodeURIComponent(it.id) + '&u=' + uid + '&t=' + encodeURIComponent(await signMaterialToken(env, uid, course, it.id));
          return json({ ok: true, ...out });
        }
        if (p === '/private/file/send' && req.method === 'POST') {
          const b = await req.json().catch(() => ({}));
          const course = String(b.course || ''), id = String(b.id || '');
          if (!/^\d{1,20}$/.test(course) || !MAT_ID_RE.test(id)) return json({ ok: false, error: 'bad_request' }, 400);
          if (!env.BOT_TOKEN) return json({ ok: false, error: 'not_configured' }, 503);
          const rk = 'filesend:' + Math.floor(Date.now() / 3600e3);
          const sent = +(await us.get(rk) || 0);
          if (sent >= MAT_SEND_HOUR) return json({ ok: false, error: 'rate_limited' }, 429);
          const m = await materialsFor(env, us, uid, course, {});
          if (!m.ok) return json({ ok: false, error: m.error, reconnect: !!m.reconnect }, m.error === 'failed' ? 502 : 409);
          const f = matFile(m.data, id);
          if (!f) return json({ ok: false, error: 'not_found' }, 404);
          if ((Number(f.size) || 0) > MAT_SEND_MAX) return json({ ok: false, error: 'too_large', max: MAT_SEND_MAX }, 413);
          let r, buf;
          try {
            r = await openMaterial(env, us, uid, f);
            const cl = Number(r.headers.get('content-length') || 0);
            if (cl > MAT_SEND_MAX) { try { if (r.body && r.body.cancel) await r.body.cancel(); } catch { } return json({ ok: false, error: 'too_large', max: MAT_SEND_MAX }, 413); }
            buf = await r.arrayBuffer();
          } catch (e) {
            if (e && e.blocked) return json({ ok: false, error: 'upstream_not_allowed' }, 400);
            if (e && e.reconnect) return json({ ok: false, error: 'no_session', reconnect: true }, 409);
            return json({ ok: false, error: 'download_failed' }, 502);
          }
          if (buf.byteLength > MAT_SEND_MAX) return json({ ok: false, error: 'too_large', max: MAT_SEND_MAX }, 413);
          await us.put(rk, String(sent + 1), { expirationTtl: 3700 });
          // The only chat this can ever reach is the requesting student's own id.
          const cname = String((m.data.course && m.data.course.name) || '').trim();
          const form = new FormData();
          form.append('chat_id', String(uid));
          form.append('caption', clean([cname, f.name].filter(Boolean).join(' · '), 1024));
          form.append('document', new Blob([buf], { type: String(r.headers.get('content-type') || 'application/octet-stream').split(';')[0] || 'application/octet-stream' }), String(f.name || 'file').replace(/[\\/\r\n"]/g, '_').slice(0, 180));
          const tgr = await tgForm(env, 'sendDocument', form);
          if (!tgr.ok) return json({ ok: false, error: 'telegram', description: String(tgr.description || '').slice(0, 160) }, 502);
          return json({ ok: true, sent: true, name: f.name });
        }
        if (p === '/private/eclass-submit' && req.method === 'POST') return json({ ok: false, error: 'not_ready', submitted: false, hint: 'Upload via the Canvas API is not connected yet. Open the assignment in e-class to submit.' }, 501);
        if (p === '/private/eclass-ai' && req.method === 'POST') {
          const allow = String(env.ECLASS_AI_PREFIXES || '').split(',').map(x => x.trim()).filter(Boolean);
          if (!allow.length) return json({ ok: false, error: 'not_configured' }, 501);
          const aiD = aiDay();
          const aiUsage = async () => { const used = +(await us.get(aiD.key) || 0); return { limit: AI_DAY_LIMIT, used, left: Math.max(0, AI_DAY_LIMIT - used), resetAt: aiD.resetAt }; };
          // Validate the request BEFORE spending a use: a bad or foreign URL must never cost one of the 30.
          const b = await req.json().catch(() => ({}));
          const pick = allowTarget(allow, b.url);
          if (!pick.url) return json({ ok: false, error: pick.error, ai: await aiUsage() }, 400);
          // One atomic increment that stops at the cap, so two requests in flight cannot both take the last use.
          const spent = await us.incr(aiD.key, AI_DAY_LIMIT, 2 * 86400);
          const nextUsage = { limit: AI_DAY_LIMIT, used: spent.n, left: Math.max(0, AI_DAY_LIMIT - spent.n), resetAt: aiD.resetAt };
          if (!spent.ok) return json({ ok: false, error: 'rate_limited', ai: nextUsage }, 429);
          const target = pick.url.href;
          const saved = await us.get('eclass:jar', 'json'); if (!saved) return json({ ok: false, error: 'no_session', hint: 'connect e-class first', ai: nextUsage }, 409);
          const jar = new Jar(saved, 3); const method = ['GET', 'POST', 'PUT'].includes(b.method) ? b.method : 'POST';
          const body = b.body == null ? undefined : typeof b.body === 'string' ? b.body : JSON.stringify(b.body);
          const headers = { accept: 'application/json, text/event-stream, */*' }; if (body && typeof b.body !== 'string') headers['content-type'] = 'application/json';
          const xs = jar.get('XSRF-TOKEN', new URL(target).hostname); if (xs) headers['x-xsrf-token'] = decodeURIComponent(xs);
          const tok = jar.get('xn_api_token', new URL(target).hostname); if (tok) headers.authorization = 'Bearer ' + tok;
          const r = await ksReq(jar, target, { method, body, headers, referer: new URL(target).origin + '/', timeout: 60000 });
          await saveEclassJar(env, us, uid, jar);
          if (r.status >= 300 && r.status < 400 || r.status === 401) return json({ ok: false, error: 'session_expired', status: r.status, ai: nextUsage }, 409);
          return json({ ok: r.status < 400, status: r.status, contentType: r.ct, body: r.text.replace(/^while\(1\);/, '').slice(0, 200000), ai: nextUsage });
        }
        return json({ error: 'not found' }, 404);
      }
      if (p === '/health') return json({ ok: true, configured: { bot: !!env.BOT_TOKEN, db: !!env.DB, credKey: !!env.CRED_KEY, credKeyOld: !!env.CRED_KEY_OLD, session: !!env.SESSION_SECRET, sidHashKey: !!env.SID_HASH_KEY, pwFpKey: !!env.PW_FP_KEY, exaone: !!env.EXAONE_API_KEY, push: !!env.PUSH_TOKEN, owner: !!env.OWNER_UID } });
      return await staticAsset(req, env);
    } catch (e) {
      const detail = String(e && e.message || e).replace(/userPass=[^&\s]*/g, 'userPass=…').slice(0, 200);
      console.error('unhandled error:', detail); // server log only; students always get a generic body
      try { captureError(e, { where: 'fetch', route: p.startsWith('/api/') ? p.split('/').slice(0, 3).join('/') : p.startsWith('/admin/') ? '/admin' : p.startsWith('/tg/') ? '/tg' : 'other' }, ctx); } catch {}
      return json(bearer(req, env.PRIVATE_PUSH_TOKEN) ? { error: 'server error', detail } : { error: 'server error' }, 500);
    }
  },
};

export default {
  async scheduled(ev, env, ctx) {
    setSentryDsn(env.SENTRY_DSN);
    try { return await handler.scheduled(ev, env, ctx); } finally { ctx.waitUntil(flushSentry()); }
  },
  async fetch(req, env, ctx) {
    setSentryDsn(env.SENTRY_DSN);
    try { return await handler.fetch(req, env, ctx); } finally { ctx.waitUntil(flushSentry()); }
  },
};
