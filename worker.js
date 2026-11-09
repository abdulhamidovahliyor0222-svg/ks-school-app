import { translateItems } from './tr.js';
// ks-school-app: private Telegram Mini App + API for Kyungsung school updates.
import { nextHop, portalLogout, portalLogin, scrapePortal, eclassStart, eclassSubmitOtp, canvasCourses, canvasAssignments, canvasAnnouncements, lmsHop, canvasAlive, Jar, LoginFailed, req as ksReq, probe, portalReason } from './ks.js';
const TABS = ['news', 'scholar', 'jobs', 'eclass', 'portal'];
const DEFAULT_STATE = { paused: false, alerts: { news: true, scholar: true, jobs: true, eclass: true, portal: true }, lastCheck: null, lastNewAt: null, mode: 'on-demand', tz: 'Asia/Seoul', privateSync: { status: 'idle', lastSynced: null, requestedAt: null, message: '', lastRunAt: null, portal: null, eclass: null, nextAllowedAt: null }, lastPublicTrigger: 0 };
const CAP = 300;
const TAB_META = { news: ['📢', 'News'], scholar: ['🎓', 'Scholarships'], jobs: ['💼', 'Jobs'], eclass: ['📚', 'E-class'], portal: ['🏫', 'Portal'] };
const PRIVATE_TYPES = ['notice', 'assignment', 'grade', 'announcement', 'timetable', 'attendance'];

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const enc = new TextEncoder();

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
// ---- app sign-in session (UI v3.1) ----
// Checks the student ID/password against the worker's own secrets only; never contacts the portal (no lockout risk).
const LOGIN_MAX_FAILS = 5, LOGIN_COOLDOWN_MS = 15 * 60 * 1000, SESSION_SHORT = 12 * 3600 * 1000, SESSION_LONG = 30 * 864e5;
async function sessionKey(env) { return env.SESSION_SECRET || hex(await hmac(String(env.BOT_TOKEN || ''), 'ks-app-session-v1')); }
export async function issueSession(env, uid, keep, now = Date.now()) {
  const epoch = (await env.KV.get('auth:epoch')) || '0'; const exp = now + (keep ? SESSION_LONG : SESSION_SHORT);
  const body = `v1.${uid}.${exp}.${epoch}`; return { token: body + '.' + hex(await hmac(await sessionKey(env), body)), exp };
}
export async function checkSession(env, token, uid, now = Date.now()) {
  const m = /^v1\.(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(token || '')); if (!m) return { ok: false, why: 'no session' };
  const body = `v1.${m[1]}.${m[2]}.${m[3]}`;
  if (!safeEq(hex(await hmac(await sessionKey(env), body)), m[4])) return { ok: false, why: 'bad session' };
  if (String(m[1]) !== String(uid)) return { ok: false, why: 'bad session' };
  if (+m[2] < now) return { ok: false, why: 'session expired' };
  if (m[3] !== ((await env.KV.get('auth:epoch')) || '0')) return { ok: false, why: 'signed out' };
  return { ok: true, exp: +m[2] };
}
async function digestEq(a, b) { // constant-time compare of arbitrary-length strings via fixed-length HMAC digests
  const k = crypto.getRandomValues(new Uint8Array(32)); return safeEq(hex(await hmac(k, String(a))), hex(await hmac(k, String(b))));
}
async function handleLogin(req, env, uid) {
  if (!env.KS_PORTAL_ID || !env.KS_PORTAL_PASSWORD) return json({ ok: false, error: 'not_configured' }, 503);
  const now = Date.now(); const f = (await env.KV.get('auth:fail', 'json')) || { n: 0, until: 0 };
  if (f.until > now) return json({ ok: false, error: 'locked', retryAt: new Date(f.until).toISOString(), retryInSec: Math.ceil((f.until - now) / 1000) }, 429);
  const b = await req.json().catch(() => ({}));
  const idOk = await digestEq(String(b.id || '').trim().toLowerCase(), String(env.KS_PORTAL_ID).trim().toLowerCase());
  const pwOk = await digestEq(String(b.password || ''), String(env.KS_PORTAL_PASSWORD));
  if (!(idOk && pwOk)) {
    const n = (f.until && f.until <= now ? 0 : f.n) + 1; const locked = n >= LOGIN_MAX_FAILS;
    await env.KV.put('auth:fail', JSON.stringify(locked ? { n: 0, until: now + LOGIN_COOLDOWN_MS } : { n, until: 0 }), { expirationTtl: 3600 });
    return json(locked ? { ok: false, error: 'locked', retryAt: new Date(now + LOGIN_COOLDOWN_MS).toISOString(), retryInSec: LOGIN_COOLDOWN_MS / 1000 } : { ok: false, error: 'wrong', left: LOGIN_MAX_FAILS - n }, locked ? 429 : 401);
  }
  if (f.n || f.until) await env.KV.put('auth:fail', JSON.stringify({ n: 0, until: 0 }), { expirationTtl: 60 });
  const s = await issueSession(env, uid, !!b.keep, now);
  return json({ ok: true, token: s.token, exp: new Date(s.exp).toISOString(), keep: !!b.keep });
}
function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}

export async function verifyInitData(initData, botToken, allowedId, maxAgeSec = 86400, now = Date.now()) {
  if (!initData || !botToken || !allowedId) return { ok: false, why: 'not configured' };
  const p = new URLSearchParams(initData);
  const hash = p.get('hash'); if (!hash) return { ok: false, why: 'no hash' };
  p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + '=' + v).join('\n');
  const secret = await hmac('WebAppData', botToken);
  if (!safeEq(hex(await hmac(secret, dcs)), hash)) return { ok: false, why: 'bad signature' };
  const age = now / 1000 - Number(p.get('auth_date') || 0);
  if (!(age < maxAgeSec)) return { ok: false, why: 'expired' };
  let user; try { user = JSON.parse(p.get('user') || '{}'); } catch { return { ok: false, why: 'bad user' }; }
  if (String(user.id) !== String(allowedId)) return { ok: false, why: 'not allowed' };
  return { ok: true, user };
}

function bearer(req, token) {
  const h = req.headers.get('authorization') || '';
  return !!token && h.startsWith('Bearer ') && safeEq(h.slice(7), token);
}

async function getState(env) { const s = await env.KV.get('state', 'json'); return fixStale({ ...DEFAULT_STATE, ...(s || {}), alerts: { ...DEFAULT_STATE.alerts, ...((s || {}).alerts || {}) }, privateSync: { ...DEFAULT_STATE.privateSync, ...((s || {}).privateSync || {}) } }); }
function fixStale(st) { const ps = st.privateSync; if (ps.status === 'error' && ps.message === 'Portal sync failed' && ps.portal && ps.portal.error) ps.message = portalReason(ps.portal.error); if (['running', 'requested'].includes(ps.status) && Date.now() - Date.parse(ps.lastRunAt || ps.requestedAt || 0) > 3 * 60 * 1000) { ps.status = 'error'; ps.message = 'Last sync was interrupted. Tap sync to retry.'; } if (ps.status === 'eclass_loading' && Date.now() - Date.parse(ps.updatedAt || ps.lastRunAt || 0) > 75 * 60e3) { ps.status = 'error'; ps.message = 'E-class loading was interrupted. Tap sync to retry.'; } if (ps.status === 'otp_needed' && Date.now() > Date.parse(ps.otpExpiresAt || ps.lastRunAt || 0) + (ps.otpExpiresAt ? 0 : 600e3)) { ps.status = 'otp_expired'; ps.message = 'The e-class code request expired. Tap to request a new code.'; } return st; }
const putState = (env, s) => env.KV.put('state', JSON.stringify(s));
async function getItems(env, tab) { return (await env.KV.get('items:' + tab, 'json')) || []; }

const clean = (v, n = 300) => (v == null ? '' : String(v)).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const cleanUrl = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };

export function normalize(raw, privateSrc) {
  const tab = privateSrc ? raw.source : raw.tab;
  if (!TABS.includes(tab)) return null;
  if (privateSrc && !['eclass', 'portal'].includes(tab)) return null;
  const type = privateSrc ? (PRIVATE_TYPES.includes(raw.type) ? raw.type : 'notice') : 'notice';
  const title = clean(raw.title); if (!title) return null;
  const it = { tab, type, title, label: clean(raw.label, 60), course: clean(raw.course, 120), date: clean(raw.date, 40), due: clean(raw.due, 40), url: cleanUrl(raw.url), ts: Date.now() };
  if (privateSrc) for (const k of ['score', 'status', 'day', 'start', 'end', 'room', 'desc', 'professor', 'credits', 'email']) if (raw[k] != null && raw[k] !== '') it[k] = clean(raw[k], k === 'desc' ? 1000 : 80);
  it.id = clean(raw.id, 120) || [tab, type, it.course, it.title, it.date, it.due].join('|').slice(0, 300);
  return it;
}

async function ingest(env, list, privateSrc, trBudget = 80) {
  const byTab = {}; const added = [];
  for (const raw of list.slice(0, 200)) { const it = normalize(raw || {}, privateSrc); if (it) (byTab[it.tab] = byTab[it.tab] || []).push(it); }
  const budget = { n: trBudget };
  for (const tab of Object.keys(byTab)) {
    const cur = await getItems(env, tab); const ids = new Set(cur.map(i => i.id)); const fresh = [];
    await translateItems(env, byTab[tab].filter(it => !ids.has(it.id) || privateSrc), budget);
    const migrated = await translateItems(env, cur, budget);
    for (const it of byTab[tab]) {
      if (ids.has(it.id)) {
        // private items may update (e.g. a grade posted later): replace in place
        if (privateSrc) { const i = cur.findIndex(c => c.id === it.id); if (i >= 0 && JSON.stringify({ ...cur[i], ts: 0 }) !== JSON.stringify({ ...it, ts: 0 })) cur[i] = { ...it, ts: cur[i].ts }; }
        continue;
      }
      ids.add(it.id); fresh.push(it);
    }
    if (fresh.length || privateSrc || migrated) await env.KV.put('items:' + tab, JSON.stringify([...fresh, ...cur].slice(0, CAP)));
    added.push(...fresh);
  }
  return added;
}

const escH = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function tg(env, method, body) {
  if (!env.BOT_TOKEN) return { ok: false, description: 'no BOT_TOKEN' };
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false }));
}

async function notify(env, origin, added, state) {
  const items = added.filter(i => state.alerts[i.tab] !== false);
  if (state.paused || !items.length || !env.ALI_CHAT_ID || !env.BOT_TOKEN) return false;
  const lines = items.slice(0, 5).map(i => `${TAB_META[i.tab][0]} <b>${escH(i.title.slice(0, 90))}</b>${i.due ? ' · ⏰ ' + escH(i.due) : ''}`);
  const more = items.length > 5 ? `\n…and ${items.length - 5} more` : '';
  const r = await tg(env, 'sendMessage', { chat_id: env.ALI_CHAT_ID, parse_mode: 'HTML', disable_web_page_preview: true,
    text: `🎓 <b>${items.length} new</b>\n\n${lines.join('\n')}${more}`,
    reply_markup: { inline_keyboard: [[{ text: '📱 Open in app', web_app: { url: origin + '/?tab=' + items[0].tab } }]] } });
  return !!r.ok;
}

const BOARDS = [['MN091', 'news', 'Campus notices'], ['MN092', 'news', 'External news'], ['MN200', 'news', 'Notice (EN)'], ['MN094', 'scholar', 'Scholarships'], ['MN095', 'jobs', 'Jobs']];
const ROW_RE = /href='\?mCode=(MN\d+)&mode=view&mgr_seq=(\d+)&board_seq=(\d+)'>([\s\S]*?)<\/a>[\s\S]*?<td class="date">([^<]*)<\/td>/g;
const decode = t => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
export function parseBoard(html, code, tab, label) {
  const out = []; let m; ROW_RE.lastIndex = 0;
  while ((m = ROW_RE.exec(html))) out.push({ tab, label, id: code + ':' + m[3], title: decode(m[4].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()), date: m[5].trim(), url: `https://kscms.ks.ac.kr/kor/CMS/Board/Board.do?mCode=${m[1]}&mode=view&mgr_seq=${m[2]}&board_seq=${m[3]}` });
  return out;
}
async function checkBoards(env, origin) {
  const errors = []; const lists = await Promise.all(BOARDS.map(async ([code, tab, label]) => {
    try { const r = await fetch('https://kscms.ks.ac.kr/kor/CMS/Board/Board.do?mCode=' + code, { headers: { 'user-agent': 'Mozilla/5.0 (ks-school-app)' }, cf: { cacheTtl: 60 } });
      if (!r.ok) throw new Error('HTTP ' + r.status); return parseBoard(await r.text(), code, tab, label);
    } catch (e) { errors.push(label + ': ' + e.message); return []; } }));
  const st = await getState(env); const firstRun = !st.baselined;
  const added = await ingest(env, lists.flat(), false);
  st.baselined = true; st.lastCheck = new Date().toISOString(); if (added.length && !firstRun) st.lastNewAt = st.lastCheck;
  if (errors.length) st.lastError = errors.join('; ').slice(0, 300); else delete st.lastError;
  await putState(env, st);
  const notified = firstRun ? false : await notify(env, origin, added, st);
  return { added: firstRun ? 0 : added.length, baseline: firstRun ? added.length : 0, errors, notified };
}


// ---------- private sync (Worker logs into the portal itself) ----------
const SYNC_EVERY_MS = 30 * 60 * 1000;
const NOTIFY_TYPES = ['grade', 'assignment', 'announcement', 'notice'];
async function pwFingerprint(env) { return hex(new Uint8Array(await hmac(env.PRIVATE_PUSH_TOKEN || 'ks', 'pw:' + env.KS_PORTAL_PASSWORD))).slice(0, 32); }
async function setSync(env, patch) { const st = await getState(env); st.privateSync = { ...st.privateSync, ...patch, updatedAt: new Date().toISOString() }; await putState(env, st); return st; }
async function storePrivate(env, origin, items, trBudget = 80) {
  const st = await getState(env); const first = !st.privateBaselined;
  const added = await ingest(env, items, true, trBudget);
  if (first) { st.privateBaselined = true; await putState(env, st); return { added: added.length, notified: false }; }
  const notified = await notify(env, origin, added.filter(i => NOTIFY_TYPES.includes(i.type)), st);
  return { added: added.length, notified };
}
// E-class data is loaded in small steps, one per request (free plan: 50 subrequests per invocation).
// State lives in KV 'eclass:flow' = { stage, jar?, courses?, cursor, tries }. Stages: verify -> (portal -> lms) -> courses -> assign* -> ann -> done.
const FLOW_TTL = 3600, STEP_BUDGET = 40, COURSES_PER_STEP = 4, TR_PER_STEP = 24;
async function startFlow(env, flow, message) { await env.KV.put('eclass:flow', JSON.stringify({ cursor: 0, tries: 0, ...flow, at: new Date().toISOString() }), { expirationTtl: FLOW_TTL }); await setSync(env, { status: 'eclass_loading', message: message || 'Loading e-class…' }); }
export async function continueEclass(env, origin) {
  const flow = await env.KV.get('eclass:flow', 'json'); if (!flow) return { ok: true, done: true, status: (await getState(env)).privateSync.status };
  if (await env.KV.get('eclass:flowlock')) return { ok: true, continue: true, busy: true };
  await env.KV.put('eclass:flowlock', '1', { expirationTtl: 60 });
  const save = f => env.KV.put('eclass:flow', JSON.stringify({ ...f, at: new Date().toISOString() }), { expirationTtl: FLOW_TTL });
  const saved = flow.jar ? null : await env.KV.get('eclass:jar', 'json');
  const jar = new Jar(flow.jar || saved || [], STEP_BUDGET); const trail = [];
  const step = flow.stage;
  try {
    if (step === 'verify' || step === 'lms' || step === 'portal') {
      if (step === 'portal') { // the portal session behind the e-class SSO expired: open a fresh one (password is the known-good secret)
        await portalLogin(jar, env.KS_PORTAL_ID || 'a2023690634', env.KS_PORTAL_PASSWORD, m => trail.push(m));
        await save({ ...flow, stage: 'lms', jar: jar.toJSON(), tries: 0 }); await setSync(env, { status: 'eclass_loading', message: 'Connecting e-class…' });
        return { ok: true, continue: true, stage: 'lms' };
      }
      if (step === 'lms') { const h = await lmsHop(jar, m => trail.push(m));
        if (h.portalLost) { if (flow.relogged) throw new Error('portal session keeps dropping'); await save({ ...flow, stage: 'portal', jar: jar.toJSON(), relogged: 1 }); return { ok: true, continue: true, stage: 'portal' }; }
        if (h.otp) await env.KV.put('debug:flow', JSON.stringify({ at: new Date().toISOString(), step, otpAgain: true, second: !!flow.second, trail }), { expirationTtl: 86400 });
        if (h.otp && flow.second) throw Object.assign(new Error('step lms: Canvas asked for 2FA again after the second code'), { final: true });
        if (h.otp) { await env.KV.put('eclass:pending', JSON.stringify({ ...h.otp, jar: jar.toJSON(), second: true }), { expirationTtl: 600 }); await env.KV.delete('eclass:flow');
          await setSync(env, { status: 'otp_needed', message: 'E-class asks for one more code (Canvas). Enter the next code.', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() }); return { ok: false, again: true }; } }
      if (await canvasAlive(jar)) {
        await env.KV.put('eclass:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 12 * 3600 });
        const pj = await env.KV.get('portal:jar', 'json'); if (pj) { await portalLogout(new Jar(pj)); await env.KV.delete('portal:jar'); }
        await save({ stage: 'courses', cursor: 0, tries: 0 }); await setSync(env, { status: 'eclass_loading', message: 'E-class connected. Loading courses…' });
        return { ok: true, continue: true, stage: 'courses', connected: true };
      }
      if (step === 'verify') { await save({ ...flow, stage: flow.portalLost ? 'portal' : 'lms', jar: jar.toJSON() }); return { ok: true, continue: true, stage: flow.portalLost ? 'portal' : 'lms' }; }
      throw new Error('Canvas did not open a session');
    }
    if (step === 'courses') { const r = await canvasCourses(jar); await storePrivate(env, origin, r.items, TR_PER_STEP);
      await save({ stage: r.courses.length ? 'assign' : 'ann', courses: r.courses, cursor: 0, tries: 0 }); await setSync(env, { status: 'eclass_loading', message: 'Loading assignments…' }); await env.KV.put('eclass:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 12 * 3600 });
      return { ok: true, continue: true, stage: 'assign' }; }
    if (step === 'assign') { const items = []; const errs = flow.errors || []; const part = flow.courses.slice(flow.cursor, flow.cursor + COURSES_PER_STEP);
      for (const c of part) { try { items.push(...await canvasAssignments(jar, c)); } catch (e) { if (e.expired || e.budget) throw e; errs.push(c.name + ': ' + e.message); } }
      await storePrivate(env, origin, items, TR_PER_STEP); const cursor = flow.cursor + part.length;
      await save({ ...flow, stage: cursor >= flow.courses.length ? 'ann' : 'assign', cursor, errors: errs, n: (flow.n || 0) + items.length, tries: 0 });
      await setSync(env, { status: 'eclass_loading', message: `Loading assignments (${cursor}/${flow.courses.length})…` }); return { ok: true, continue: true, stage: 'assign', cursor }; }
    if (step === 'ann') { let items = []; const errs = flow.errors || [];
      try { items = await canvasAnnouncements(jar, flow.courses || []); } catch (e) { if (e.expired || e.budget) throw e; errs.push('announcements: ' + e.message); }
      const s = await storePrivate(env, origin, items, TR_PER_STEP); await env.KV.delete('eclass:flow');
      await env.KV.put('eclass:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 12 * 3600 });
      const done = new Date().toISOString(); await setSync(env, { status: 'ok', message: errs.length ? 'partial: ' + errs.join('; ').slice(0, 200) : '', lastSynced: done, eclass: { ok: true, items: (flow.n || 0) + items.length, added: s.added, errors: errs, at: done } });
      return { ok: true, done: true, status: 'ok' }; }
    throw new Error('unknown stage ' + step);
  } catch (e) {
    await env.KV.put('debug:flow', JSON.stringify({ at: new Date().toISOString(), step, error: String(e.message), trail, n: jar.n }), { expirationTtl: 86400 });
    if (e.expired && !['verify', 'lms', 'portal'].includes(step)) { await env.KV.delete('eclass:flow'); await env.KV.delete('eclass:jar'); await setSync(env, { status: 'error', message: 'E-class session expired. Tap "Connect e-class" to enter a new code.', eclass: { ok: false, error: 'expired' } }); return { ok: false, error: 'expired' }; }
    if (!e.final && (flow.tries || 0) < 2 && (e.budget || /subrequest|timeout|abort/i.test(e.message))) { await save({ ...flow, tries: (flow.tries || 0) + 1 }); return { ok: true, continue: true, retry: true, stage: step }; }
    if (e instanceof LoginFailed) await env.KV.put('portal:lock', await pwFingerprint(env));
    await env.KV.delete('eclass:flow'); await env.KV.delete('eclass:pending'); if (e.final) { await setSync(env, { status: 'error', message: 'E-class sign-in stopped at step "' + step + '": Canvas still asks for a code after the second one. No more codes needed now; I\'ll look into it.', eclass: { ok: false, error: String(e.message).slice(0, 150) } }); return { ok: false, error: String(e.message).slice(0, 150) }; }
    await setSync(env, { status: 'error', message: 'E-class could not finish signing in (' + String(e.message).slice(0, 80) + '). Tap "Connect e-class" to try again with a new code.', eclass: { ok: false, error: String(e.message).slice(0, 150) } });
    return { ok: false, error: String(e.message).slice(0, 150) };
  } finally { await env.KV.delete('eclass:flowlock'); }
}
export async function runPrivateSync(env, origin, source, force = false) {
  const st = await getState(env); const ps = st.privateSync; const now = Date.now();
  if (!env.KS_PORTAL_PASSWORD) { await setSync(env, { status: 'needs_password', message: 'KS_PORTAL_PASSWORD secret is not set' }); return { ok: false, status: 'needs_password' }; }
  if (ps.status === 'running' && now - Date.parse(ps.lastRunAt || 0) < 3 * 60 * 1000) return { ok: true, status: 'running', skipped: 'already running' };
  // user gate: only app (user) runs consume it; admin/automation runs never block the user
  const isUser = source === 'app';
  const userLast = ps.userRunAt || null;
  let connectOnly = false;
  if (!force && isUser && userLast && now - Date.parse(userLast) < SYNC_EVERY_MS) {
    // e-class not connected and no code pending: allow a "Connect e-class" run (max once per 10 min) so the user can enter a code
    const eclassOn = !!(await env.KV.get('eclass:jar'));
    if (!eclassOn && ps.status !== 'otp_needed' && !(ps.eclassConnectAt && now - Date.parse(ps.eclassConnectAt) < 10 * 60e3)) connectOnly = true;
    else return { ok: true, status: ps.status, throttled: true, nextAllowedAt: ps.nextAllowedAt, eclassConnected: eclassOn };
  }
  if (!isUser && ps.status === 'otp_needed' && Date.now() < Date.parse(ps.otpExpiresAt || 0)) return { ok: true, status: ps.status, skipped: 'e-class code pending; admin run would break it' };
  if (!force && !isUser && ps.adminRunAt && now - Date.parse(ps.adminRunAt) < 5 * 60e3) return { ok: true, status: ps.status, throttled: true, admin: true };
  const fp = await pwFingerprint(env);
  if ((await env.KV.get('portal:lock')) === fp) { await setSync(env, { status: 'login_blocked', message: 'Last login was rejected. Auto-login is paused until the password secret is changed (protects against lockout).' }); return { ok: false, status: 'login_blocked' }; }
  const startedAt = new Date(now).toISOString();
  await setSync(env, { status: 'running', lastRunAt: startedAt, requestedAt: startedAt, message: 'via ' + source, ...(isUser ? (connectOnly ? { eclassConnectAt: startedAt } : { userRunAt: startedAt, nextAllowedAt: new Date(now + SYNC_EVERY_MS).toISOString() }) : { adminRunAt: startedAt }) });
  const result = { source, portal: null, eclass: null };
  let portal;
  try { const old = await env.KV.get('portal:jar', 'json'); if (old) { await portalLogout(new Jar(old)); await env.KV.delete('portal:jar'); } portal = await scrapePortal(env); await env.KV.put('portal:jar', JSON.stringify(portal.jar.toJSON()), { expirationTtl: 3600 }); }
  catch (e) {
    if (e instanceof LoginFailed) { await env.KV.put('portal:lock', fp); await setSync(env, { status: 'login_blocked', portal: { ok: false, at: startedAt, error: 'login rejected' }, message: 'Portal rejected the password. Auto-login paused until the secret is changed.' }); return { ok: false, status: 'login_blocked' }; }
    await env.KV.put('debug:portalFail', JSON.stringify({ at: startedAt, error: String(e.message), trail: e.trail || [], snippet: e.snippet || '' }), { expirationTtl: 7 * 86400 });
    await setSync(env, { status: 'error', portal: { ok: false, at: startedAt, error: String(e.message).slice(0, 200) }, message: portalReason(e.message) }); return { ok: false, status: 'error', error: String(e.message).slice(0, 200) };
  }
  await env.KV.put('debug:portal', JSON.stringify({ at: startedAt, shapes: portal.shapes, errors: portal.errors }), { expirationTtl: 7 * 86400 });
  const sp = await storePrivate(env, origin, portal.items);
  result.portal = { ok: true, at: startedAt, items: portal.items.length, added: sp.added, errors: portal.errors };
  // e-class: reuse a saved Canvas session if still valid, else (app only) start SSO and ask for the OTP
  let status = 'ok', message = '', otpExpiresAt = null;
  try {
    const saved = await env.KV.get('eclass:jar', 'json');
    if (saved) { if (await canvasAlive(new Jar(saved))) { status = 'eclass_loading'; result.eclass = { ok: true, continue: true }; } else await env.KV.delete('eclass:jar'); }
    if (!result.eclass) {
      if (source === 'app') {
        const s = await eclassStart(portal.jar);
        if (s.otp) { await env.KV.put('eclass:pending', JSON.stringify(s.pending), { expirationTtl: 600 }); status = 'otp_needed'; message = 'Enter the 6-digit Google OTP code for e-class'; otpExpiresAt = new Date(Date.now() + 590e3).toISOString(); result.eclass = { ok: false, otp_needed: true }; }
        else { await env.KV.put('eclass:jar', JSON.stringify(portal.jar.toJSON()), { expirationTtl: 12 * 3600 }); status = 'eclass_loading'; result.eclass = { ok: true, continue: true }; }
      } else { result.eclass = { ok: false, skipped: 'needs OTP; open the app' }; }
    }
  } catch (e) { result.eclass = { ok: false, error: String(e.message).slice(0, 200) }; if (e.raw) await env.KV.put('debug:eclass', e.raw, { expirationTtl: 86400 }); }
  // keep the portal SSO session alive while an e-class OTP is pending; it is logged out after the OTP (or by the next sync)
  if (status === 'otp_needed') await env.KV.put('portal:jar', JSON.stringify(portal.jar.toJSON()), { expirationTtl: 3600 });
  else { await portalLogout(portal.jar); await env.KV.delete('portal:jar'); }
  if (status === 'ok' && portal.errors.length) message = 'partial: ' + portal.errors.join('; ').slice(0, 200);
  const done = new Date().toISOString();
  if (status === 'eclass_loading') { await env.KV.put('eclass:flow', JSON.stringify({ stage: 'courses', cursor: 0, tries: 0, at: done }), { expirationTtl: FLOW_TTL }); message = 'Loading e-class…'; }
  await setSync(env, { status, message, otpExpiresAt, lastSynced: done, portal: result.portal, ...(status === 'eclass_loading' ? {} : { eclass: { ...result.eclass, at: done } }) });
  return { ok: true, status, ...result, ...(status === 'eclass_loading' ? { continue: true } : {}) };
}
// Keep the Canvas session warm: one light authenticated GET; on success re-save the (refreshed) cookies for another 12 h.
export async function eclassKeepAlive(env) {
  const saved = await env.KV.get('eclass:jar', 'json'); if (!saved) return { ok: false, reason: 'no session' };
  const jar = new Jar(saved);
  try { const r = await ksReq(jar, 'https://canvas.ks.ac.kr/api/v1/users/self', { headers: { accept: 'application/json' }, timeout: 15000 });
    if (r.status === 200) { await env.KV.put('eclass:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 12 * 3600 }); await env.KV.put('eclass:alive', new Date().toISOString(), { expirationTtl: 12 * 3600 }); return { ok: true }; }
    if (r.status === 401 || (r.status >= 300 && r.status < 400)) { await env.KV.delete('eclass:jar'); return { ok: false, reason: 'expired ' + r.status }; }
    return { ok: false, reason: 'status ' + r.status };
  } catch (e) { return { ok: false, reason: e.message }; }
}
export async function submitOtp(env, origin, code) {
  const pending = await env.KV.get('eclass:pending', 'json');
  if (!pending) return { ok: false, error: 'This code request has expired. Tap "Connect e-class" for a new one.' };
  const trail = []; const jar0 = pending.jar; let r;
  const dbg = async (extra) => env.KV.put('debug:otp', JSON.stringify({ at: new Date().toISOString(), trail, ...extra }), { expirationTtl: 86400 });
  try { r = await eclassSubmitOtp({ ...pending, jar: jar0 }, code, m => trail.push(m), STEP_BUDGET); }
  catch (e) { // code POST itself never ran or failed: keep the pending request so the user can retry with the next code
    const accepted = trail.some(t => /^otp 20[04]/.test(t)); await dbg({ error: e.message, accepted });
    if (!accepted) return { ok: false, error: 'E-class did not answer. Try the next code in a moment.' };
    await env.KV.delete('eclass:pending'); await startFlow(env, { stage: 'verify', jar: e.jar || jar0, portalLost: false, second: !!pending.second }, 'Code accepted. Connecting e-class…');
    return { ok: true, continue: true };
  }
  if (!r.ok) { await dbg({ result: r }); return { ok: false, wrong: !!r.wrong, error: r.wrong ? 'Wrong or already-used code. Wait for the next code and enter it.' : 'E-class did not accept the code step (' + r.status + '). Try the next code.' }; }
  await env.KV.delete('eclass:pending');
  if (r.again) {
    await dbg({ again: true, second: !!pending.second, fromCc: r.fromCc || '', pages: (r.pages || []).map(p => p.split('\n')[0].split('?')[0]) });
    if (pending.second) { await setSync(env, { status: 'error', message: 'E-class sign-in stopped at step "callback": Canvas still asks for a code after the second one. No more codes needed now.' }); return { ok: false, error: 'e-class asked for a code again; stopped' }; }
    await env.KV.put('eclass:pending', JSON.stringify({ ...r.again, second: true }), { expirationTtl: 600 });
    await setSync(env, { status: 'otp_needed', message: 'E-class asks for one more code (Canvas). Enter the next code.', otpExpiresAt: new Date(Date.now() + 590e3).toISOString() });
    return { ok: false, again: true, error: 'Code accepted. E-class asks for one more code: wait for the next code and enter it.' };
  }
  await dbg({ ok: true, second: !!pending.second, portalLost: !!r.portalLost, n: r.jar.n, fromCc: r.fromCc || '', pages: (r.pages || []).map(p => p.split('\n')[0].split('?')[0]) });
  await startFlow(env, { stage: 'verify', jar: r.jar.toJSON(), portalLost: !!r.portalLost, second: !!pending.second }, 'Code accepted. Connecting e-class…');
  return { ok: true, continue: true };
}

export default {
  async scheduled(ev, env, ctx) { if (ev.cron === '*/30 * * * *') { ctx.waitUntil((async () => { if (await env.KV.get('eclass:flow')) return continueEclass(env, env.APP_ORIGIN || 'https://ks-school-app.allen-ali.workers.dev'); return eclassKeepAlive(env); })()); return; } ctx.waitUntil(checkBoards(env, env.APP_ORIGIN || 'https://ks-school-app.allen-ali.workers.dev')); },

  async fetch(req, env, ctx) {
    const url = new URL(req.url); const p = url.pathname; const origin = url.origin;
    try {
      // ---- machine endpoints (token auth) ----
      if (p === '/push' && req.method === 'POST') {
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const b = await req.json(); const st = await getState(env);
        const added = await ingest(env, Array.isArray(b.items) ? b.items : [], false);
        st.lastCheck = clean(b.lastCheck, 60) || new Date().toISOString(); if (added.length) st.lastNewAt = st.lastCheck;
        if (b.error) st.lastError = clean(b.error, 300); else delete st.lastError;
        await putState(env, st);
        const notified = b.notify === false ? false : await notify(env, origin, added, st);
        return json({ ok: true, added: added.length, notified });
      }
      if (p === '/push/private' && req.method === 'POST') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const b = await req.json(); const list = Array.isArray(b.items) ? b.items : [b];
        const added = await ingest(env, list, true); const st = await getState(env);
        st.privateSync = { ...st.privateSync, status: 'ok', lastSynced: new Date().toISOString(), message: '' }; await putState(env, st);
        const notified = b.notify === false ? false : await notify(env, origin, added, st);
        return json({ ok: true, added: added.length, notified });
      }
      if (p === '/tg/webhook' && req.method === 'POST') {
        if (!env.TG_WEBHOOK_SECRET || !safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', env.TG_WEBHOOK_SECRET)) return new Response('no', { status: 401 });
        const u = await req.json().catch(() => ({})); const m = u.message;
        if (m && m.from && String(m.from.id) === String(env.ALLOWED_USER_ID)) {
          const st = await getState(env);
          await tg(env, 'sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', text: `🎓 <b>KS School</b>\n${st.paused ? '⏸ Notifications paused' : '▶️ Notifications on'} · last check ${st.lastCheck ? new Date(st.lastCheck).toLocaleString('en-GB', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }) + ' KST' : 'never'}`, reply_markup: { inline_keyboard: [[{ text: '📱 Open app', web_app: { url: origin + '/' } }]] } });
        } else if (m && m.chat && m.chat.type === 'private') {
          await tg(env, 'sendMessage', { chat_id: m.chat.id, text: 'This bot is private.' });
        }
        return new Response('ok');
      }
      if (p === '/private/sync' && req.method === 'GET') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const st = await getState(env); return json(st.privateSync);
      }
      if (p === '/private/status' && req.method === 'POST') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const b = await req.json(); const st = await getState(env);
        const allowed = ['idle', 'requested', 'running', 'eclass_loading', 'ok', 'otp_needed', 'otp_expired', 'error', 'needs_password', 'login_blocked'];
        if (!allowed.includes(b.status)) return json({ error: 'status must be one of ' + allowed.join(',') }, 400);
        st.privateSync = { ...st.privateSync, status: b.status, message: clean(b.message, 300) };
        if (b.status === 'ok') st.privateSync.lastSynced = new Date().toISOString();
        if (b.replace && Array.isArray(b.replace)) for (const t of b.replace) if (['eclass', 'portal'].includes(t)) await env.KV.put('items:' + t, '[]');
        await putState(env, st); return json({ ok: true, privateSync: st.privateSync });
      }
      if (p === '/private/run' && req.method === 'POST') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        return json(await runPrivateSync(env, origin, url.searchParams.get('source') === 'app' ? 'app' : 'n8n', url.searchParams.get('force') === '1'));
      }
      if (p === '/private/probe' && req.method === 'POST') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        if (!env.KS_PORTAL_PASSWORD || (await env.KV.get('portal:lock'))) return json({ error: 'no password or login blocked' }, 409);
        const b = await req.json(); try { return json(await probe(env, b.list || [])); } catch (e) { if (e instanceof LoginFailed) await env.KV.put('portal:lock', await pwFingerprint(env)); return json({ error: e.message }, 500); }
      }
      if (p === '/private/debug' && req.method === 'GET') {
        if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        return json({ ...(await env.KV.get('debug:portal', 'json') || {}), eclassRaw: await env.KV.get('debug:eclass'), otp: await env.KV.get('debug:otp', 'json'), portalFail: await env.KV.get('debug:portalFail', 'json'), flow: await env.KV.get('debug:flow', 'json') });
      }
      if (p === '/private/sync/continue' && req.method === 'POST') { if (!bearer(req, env.PRIVATE_PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401); return json({ ...(await continueEclass(env, origin)), privateSync: (await getState(env)).privateSync }); }
      if (p === '/api/sync/continue' && req.method === 'POST') {
        const v = await verifyInitData(req.headers.get('x-init-data'), env.BOT_TOKEN, env.ALLOWED_USER_ID);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        { const ss = await checkSession(env, req.headers.get('x-session'), v.user.id); if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401); }
        return json({ ...(await continueEclass(env, origin)), privateSync: (await getState(env)).privateSync });
      }
      if ((p === '/private/otp' || p === '/api/otp') && req.method === 'POST') {
        const v = await verifyInitData(req.headers.get('x-init-data'), env.BOT_TOKEN, env.ALLOWED_USER_ID);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        if (p === '/api/otp') { const ss = await checkSession(env, req.headers.get('x-session'), v.user.id); if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401); }
        const b = await req.json().catch(() => ({})); const code = String(b.code || '').replace(/\s/g, '');
        if (!/^\d{6}$/.test(code)) return json({ ok: false, error: 'code must be 6 digits' }, 400);
        return json(await submitOtp(env, origin, code));
      }
      if (p === '/private/eclass-submit' && req.method === 'POST') {
        // Stub: e-class (Canvas) upload is not wired yet. Never submits anything; the app opens the assignment in e-class instead.
        const v = await verifyInitData(req.headers.get('x-init-data'), env.BOT_TOKEN, env.ALLOWED_USER_ID);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        { const ss = await checkSession(env, req.headers.get('x-session'), v.user.id); if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401); }
        return json({ ok: false, error: 'not_ready', submitted: false, hint: 'Upload via the Canvas API is not connected yet. Open the assignment in e-class to submit.' }, 501);
      }
      if (p === '/private/eclass-ai' && req.method === 'POST') {
        const v = await verifyInitData(req.headers.get('x-init-data'), env.BOT_TOKEN, env.ALLOWED_USER_ID);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        { const ss = await checkSession(env, req.headers.get('x-session'), v.user.id); if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401); }
        // ECLASS_AI_PREFIXES: comma-separated absolute URL prefixes (set once the AI tool endpoint is identified)
        const allow = String(env.ECLASS_AI_PREFIXES || '').split(',').map(x => x.trim()).filter(Boolean);
        if (!allow.length) return json({ ok: false, error: 'not_configured' }, 501);
        const b = await req.json().catch(() => ({})); let target;
        try { target = new URL(String(b.url || ''), allow[0]).href; } catch { return json({ ok: false, error: 'bad url' }, 400); }
        if (!allow.some(a => target.startsWith(a))) return json({ ok: false, error: 'url not allowed' }, 400);
        const saved = await env.KV.get('eclass:jar', 'json'); if (!saved) return json({ ok: false, error: 'no_session', hint: 'sync and enter OTP first' }, 409);
        const jar = new Jar(saved); const method = ['GET', 'POST', 'PUT'].includes(b.method) ? b.method : 'POST';
        const body = b.body == null ? undefined : typeof b.body === 'string' ? b.body : JSON.stringify(b.body);
        const headers = { accept: 'application/json, text/event-stream, */*' }; if (body && typeof b.body !== 'string') headers['content-type'] = 'application/json';
        const xs = jar.get('XSRF-TOKEN', new URL(target).hostname); if (xs) headers['x-xsrf-token'] = decodeURIComponent(xs);
        const tok = jar.get('xn_api_token', new URL(target).hostname); if (tok) headers.authorization = 'Bearer ' + tok;
        const r = await ksReq(jar, target, { method, body, headers, referer: new URL(target).origin + '/', timeout: 60000 });
        await env.KV.put('eclass:jar', JSON.stringify(jar.toJSON()), { expirationTtl: 12 * 3600 });
        if (r.status >= 300 && r.status < 400 || r.status === 401) return json({ ok: false, error: 'session_expired', status: r.status }, 409);
        return json({ ok: r.status < 400, status: r.status, contentType: r.ct, body: r.text.replace(/^while\(1\);/, '').slice(0, 200000) });
      }
      if (p === '/n8n/state' && req.method === 'GET') {
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        return json(await getState(env));
      }
      if (p === '/admin/check' && req.method === 'POST') {
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        return json(await checkBoards(env, origin));
      }
      if (p === '/admin/setup' && req.method === 'POST') {
        if (!bearer(req, env.PUSH_TOKEN)) return json({ error: 'unauthorized' }, 401);
        const menu = await tg(env, 'setChatMenuButton', { ...(env.ALI_CHAT_ID ? { chat_id: Number(env.ALI_CHAT_ID) } : {}), menu_button: { type: 'web_app', text: '🎓 Open app', web_app: { url: origin + '/' } } });
        const cmds = await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Open the school app' }] });
        const hook = env.TG_WEBHOOK_SECRET ? await tg(env, 'setWebhook', { url: origin + '/tg/webhook', secret_token: env.TG_WEBHOOK_SECRET, allowed_updates: ['message'] }) : { ok: false, description: 'no TG_WEBHOOK_SECRET' };
        return json({ menu: menu.ok, commands: cmds.ok, webhook: hook.ok, errs: [menu.description, cmds.description, hook.description].filter(Boolean) });
      }
      // ---- mini app API (Telegram initData auth) ----
      if (p.startsWith('/api/')) {
        const v = await verifyInitData(req.headers.get('x-init-data'), env.BOT_TOKEN, env.ALLOWED_USER_ID);
        if (!v.ok) return json({ error: 'forbidden', why: v.why }, 403);
        if (p === '/api/login' && req.method === 'POST') return handleLogin(req, env, v.user.id);
        const ss = await checkSession(env, req.headers.get('x-session'), v.user.id);
        if (!ss.ok) return json({ error: 'auth', why: ss.why }, 401);
        if (p === '/api/logout' && req.method === 'POST') { await env.KV.put('auth:epoch', String(Date.now())); return json({ ok: true }); }
        if (p === '/api/feed' && req.method === 'GET') {
          const [state, ...lists] = await Promise.all([getState(env), ...TABS.map(t => getItems(env, t))]);
          const items = {}; TABS.forEach((t, i) => (items[t] = lists[i]));
          const ps = state.privateSync; const due = env.KS_PORTAL_PASSWORD && (!ps.userRunAt || Date.now() - Date.parse(ps.userRunAt) >= SYNC_EVERY_MS) && ps.status !== 'login_blocked';
          return json({ state, items, me: { first_name: v.user.first_name }, n8n: !!env.N8N_CHECK_URL, sync: { due: !!due, everyMin: 30, passwordSet: !!env.KS_PORTAL_PASSWORD }, eclass: { connected: !!(await env.KV.get('eclass:jar')), aiConfigured: !!String(env.ECLASS_AI_PREFIXES || '').trim() } });
        }
        if (p === '/api/state' && req.method === 'POST') {
          const b = await req.json(); const st = await getState(env);
          if (typeof b.paused === 'boolean') st.paused = b.paused;
          if (b.alerts && typeof b.alerts === 'object') for (const t of TABS) if (typeof b.alerts[t] === 'boolean') st.alerts[t] = b.alerts[t];
          await putState(env, st); return json({ ok: true, state: st });
        }
        if (p === '/api/check' && req.method === 'POST') {
          const st = await getState(env); const b = await req.json().catch(() => ({}));
          if (Date.now() - (st.lastPublicTrigger || 0) < (b.force ? 30000 : 120000)) return json({ ok: true, throttled: true });
          st.lastPublicTrigger = Date.now(); await putState(env, st);
          const res = await checkBoards(env, origin);
          if (env.N8N_CHECK_URL) ctx.waitUntil(fetch(env.N8N_CHECK_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-ks-token': env.N8N_WEBHOOK_TOKEN || '' }, body: '{"source":"app"}' }).catch(() => {}));
          return json({ ok: true, ...res });
        }
        if (p === '/api/contacts') { // manual contacts (additive endpoint, UI v3)
          if (req.method === 'GET') return json({ contacts: (await env.KV.get('contacts', 'json')) || [] });
          if (req.method === 'POST') {
            const b = await req.json().catch(() => ({}));
            const list = (Array.isArray(b.contacts) ? b.contacts : []).slice(0, 50).map(c => ({ id: clean(c && c.id, 40) || crypto.randomUUID().slice(0, 8), name: clean(c && c.name, 80), email: clean(c && c.email, 120), role: clean(c && c.role, 80), course: clean(c && c.course, 120), phone: clean(c && c.phone, 40) }))
              .filter(c => c.name && (!c.email || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email)));
            await env.KV.put('contacts', JSON.stringify(list)); return json({ ok: true, contacts: list });
          }
        }
        if (p === '/api/sync' && req.method === 'POST') {
          const r = await runPrivateSync(env, origin, 'app'); const st = await getState(env);
          return json({ ...r, privateSync: st.privateSync });
        }
        return json({ error: 'not found' }, 404);
      }
      if (p === '/health') return json({ ok: true, configured: { bot: !!env.BOT_TOKEN, user: !!env.ALLOWED_USER_ID, chat: !!env.ALI_CHAT_ID, push: !!env.PUSH_TOKEN, private: !!env.PRIVATE_PUSH_TOKEN, n8n: !!env.N8N_CHECK_URL, portalPassword: !!env.KS_PORTAL_PASSWORD } });
      return env.ASSETS.fetch(req);
    } catch (e) {
      return json({ error: 'server error', detail: String(e && e.message || e).slice(0, 200) }, 500);
    }
  },
};
