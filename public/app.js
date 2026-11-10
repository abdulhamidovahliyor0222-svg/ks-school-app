(() => {
'use strict';
const L = window.KSL;
const tg = window.Telegram && Telegram.WebApp;
const Q = new URLSearchParams(location.search);
const initData = tg ? tg.initData : '';
const DEMO = Q.has('demo');
const $ = s => document.querySelector(s);
const view = $('#view');
const ICON = { news: 'icon_news_256.svg', scholar: 'icon_scholarships_256.svg', jobs: 'icon_jobs_256.svg', eclass: 'icon_eclass_256.svg', portal: 'icon_portal_256.svg', settings: 'icon_settings_256.svg' };
const LABEL = { news: 'News', scholar: 'Scholarships', jobs: 'Jobs', eclass: 'E-class', portal: 'Portal' };
const DNAME = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const VIEWS_OK = ['home', 'timetable', 'perf', 'updates', 'more', 'account'];
const tabAlias = Q.get('tab') === 'grades' ? 'perf' : Q.get('tab');
const S = { data: null, me: null, acct: null, consent: null, connect: null, ppw: null, aLoading: 0, view: VIEWS_OK.includes(tabAlias) ? tabAlias : 'home', sub: Q.get('sub') || null, seg: {}, q: '', loading: true, err: null, sort: 'score', calSel: null, calMonth: null, celebrated: false, refresh: null };
if (Q.get('seg') === 'day') S.seg.tt = 'day';
if (Q.get('seg')) S.seg.asg = Q.get('seg') === 'day' ? undefined : Q.get('seg');
if (['deadlines', 'calendar', 'attendance', 'settings', 'sync', 'contacts', 'compose', 'assignments', 'assignment', 'submit', 'account', 'invite'].includes(Q.get('tab'))) { S.view = 'more'; S.sub = Q.get('tab'); }
if (Q.get('tab') === 'ai') { S.view = 'more'; S.sub = null; }
if (Q.get('tab') === 'privacy') { S.view = 'more'; S.sub = 'account'; }
if (Q.get('tab') === 'refresh') { S.view = Q.get('from') === 'more' ? 'more' : 'home'; if (!Q.get('open')) Q.set('open', 'refresh:' + (Q.get('rs') || 'busy')); }

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function botUsername() {
  const fromInv = S.invite && S.invite.username;
  const fromWin = typeof window !== 'undefined' && window.__KS_BOT_USERNAME;
  const fromMeta = typeof document !== 'undefined' && document.querySelector('meta[name="ks-bot"]') && document.querySelector('meta[name="ks-bot"]').content;
  return String(fromInv || fromWin || fromMeta || 'korean_universities_bot').replace(/^@/, '');
}
function botHandle() { return '@' + botUsername(); }
const hap = (k = 'light') => { try { const H = tg.HapticFeedback; k === 'ok' ? H.notificationOccurred('success') : k === 'error' || k === 'warning' ? H.notificationOccurred(k) : k === 'sel' ? H.selectionChanged() : H.impactOccurred(k); } catch {} };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); const sr = $('#sr'); if (sr) sr.textContent = m; clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); };
const ago = iso => { if (!iso) return 'never'; const d = typeof iso === 'number' ? new Date(iso) : (L.parseDate(iso) || new Date(iso)); if (isNaN(d)) return String(iso); const m = Math.round((Date.now() - d) / 6e4); if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; const h = Math.round(m / 60); if (h < 24) return h + 'h ago'; return Math.round(h / 24) + 'd ago'; };
const fmtMin = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const fmtDue = d => d.toLocaleString('en-GB', { timeZone: 'Asia/Seoul', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const shortDate = v => { const d = v && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.slice(0, 10) + 'T00:00:00Z') : null; if (!d || isNaN(d)) return v || ''; const y = d.getUTCFullYear() !== new Date().getUTCFullYear(); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: y ? 'numeric' : undefined, timeZone: 'UTC' }); };
const ABBR = { communication: 'Comm.', photography: 'Photo.', hospitality: 'Hosp.', management: 'Mgmt', preparation: 'Prep.', statistics: 'Stats', introduction: 'Intro.', destinations: 'Dest.', engineering: 'Eng.', essentials: 'Ess.', resources: 'Res.', resource: 'Res.', industry: 'Ind.', programming: 'Prog.', business: 'Bus.', international: 'Intl.', applied: 'Appl.', structures: 'Struct.', language: 'Lang.' };
const shortCourse = n => { const s = String(n || '').replace(/^mooc\s*\(?(.+?)\)?$/i, '$1'); if (s.length <= 16) return s; return s.replace(/[:/]/g, ' ').split(/\s+/).filter(w => w && !/^(of|and|to|in|the|for|&)$/i.test(w)).map(w => { const k = w.toLowerCase(); const a = ABBR[k] || (w.length > 9 ? w.slice(0, 5) + '.' : w); return w === w.toUpperCase() && w.length > 3 ? a.toUpperCase().replace(/\.$/, '.') : a; }).join(' '); };
const pct = v => v == null ? '—' : Math.round(v) + '%';
const I = { // inline icons
  refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  l: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>', r: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M21 4v5h-5M3 20v-5h5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v11s-1 1-4 1-5-2-8-2-4 1-4 1"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3 7 9 6 9-6"/></svg>',
  clip: '<svg viewBox="0 0 24 24"><path d="m21.4 11-8.5 8.5a6 6 0 0 1-8.5-8.5l8.5-8.5a4 4 0 0 1 5.7 5.7l-8.5 8.5a2 2 0 0 1-2.8-2.8l7.8-7.8"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3 2 21h20zM12 10v5M12 18v.5"/></svg>',
  alarm: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3"/></svg>',
};

// ---- session token: Telegram CloudStorage (synced across Ali's devices) + localStorage fallback ----
const TOK = 'ks_session';
const Sess = {
  t: null,
  read() { try { const v = JSON.parse(localStorage.getItem(TOK) || 'null'); if (v && Date.parse(v.exp) > Date.now()) return v.token; } catch {} return null; },
  async load() { this.t = this.read(); if (this.t || !(tg && tg.CloudStorage)) return this.t;
    this.t = await new Promise(res => { try { tg.CloudStorage.getItem(TOK, (e, v) => { try { const o = !e && v ? JSON.parse(v) : null; res(o && Date.parse(o.exp) > Date.now() ? o.token : null); } catch { res(null); } }); setTimeout(() => res(null), 1500); } catch { res(null); } });
    return this.t; },
  save(token, exp) { this.t = token; const v = JSON.stringify({ token, exp }); try { localStorage.setItem(TOK, v); } catch {} try { tg && tg.CloudStorage && tg.CloudStorage.setItem(TOK, v); } catch {} },
  clear() { this.t = null; try { localStorage.removeItem(TOK); } catch {} try { tg && tg.CloudStorage && tg.CloudStorage.removeItem(TOK); } catch {} },
};
async function api(path, body) {
  if (DEMO) return window.demoApi(path, body);
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': initData, 'x-session': Sess.t || '', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.why = j.why; e.status = r.status; e.body = j; if (r.status === 401 && j.error === 'auth' && path !== '/api/login') { Sess.clear(); setTimeout(() => showLogin(j.why), 0); } throw e; }
  return j;
}

// ---------- derived data ----------
const all = () => S.data ? S.data.items : { news: [], scholar: [], jobs: [], eclass: [], portal: [] };
const priv = () => all().eclass.concat(all().portal);
let memo = { key: null };
function D() {
  const key = S.data ? S.data._v : 0; const minute = Math.floor(Date.now() / 6e4);
  if (memo.key === key && memo.minute === minute) return memo;
  const p = priv(); const C = L.courses(p); const tt = L.timetable(p);
  memo = { key, minute, C, tt, perf: L.performance(p), dl: L.deadlines(p), next: L.nextClass(tt), now: L.kstNow() };
  return memo;
}
function portalMe() { return (S.data && S.data.me) || (S.me && S.me.me) || S.me || {}; }
function studentName(fallback) {
  const me = portalMe();
  const n = L.displayName ? L.displayName(me, '') : (me.name || '');
  const tg = me.telegram_first_name || '';
  if (n && n !== tg) return n;
  return fallback || 'Student';
}
function roomText(raw) { return (L.formatRoom ? L.formatRoom(raw) : '') || raw || ''; }
function clearClientCaches() {
  S.data = null; S.invite = null; S.acct = null; S.contacts = null; S.asgId = null; S.err = null; memo.key = null;
  if (S.me) { delete S.me.me; delete S.me.name; delete S.me.name_en; delete S.me.name_ko; delete S.me.first_name; }
  try {
    const keep = new Set(['ks_invite_prompted']);
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('ks_') && !keep.has(k)) keys.push(k); }
    keys.forEach(k => localStorage.removeItem(k));
  } catch {}
}
function rememberSid(sid) { try { if (sid) localStorage.setItem('ks_sid', sid); } catch {} }
function maybeSwitchStudent(sid) {
  if (!sid) return;
  let prev = '';
  try { prev = localStorage.getItem('ks_sid') || ''; } catch {}
  if (prev && prev !== sid) clearClientCaches();
  rememberSid(sid);
}
const isNew = it => Date.now() - (it.ts || 0) < 2 * 864e5;
function notices() {
  const a = all(); const p = priv().filter(i => ['notice', 'announcement'].includes(i.type));
  return p.concat(a.news, a.scholar, a.jobs).sort((x, y) => (L.parseDate(y.date) || new Date(y.ts || 0)) - (L.parseDate(x.date) || new Date(x.ts || 0)) || (y.ts || 0) - (x.ts || 0));
}

// ---------- components ----------
function ring(v, size = 44, stroke = 5, color = 'var(--mint)', label) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = v == null ? c : c * (1 - Math.max(0, Math.min(100, v)) / 100);
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle class="tr" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="pr" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke="${color}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${off}"/></svg><div class="c" style="font-size:${Math.max(10, Math.round(size * .26))}px">${label != null ? label : v == null ? '<span class="na">—</span>' : Math.round(v)}</div></div>`;
}
function spark(vals, color) {
  if (!vals || vals.length < 2) return `<svg class="spark" viewBox="0 0 84 36"><path d="M2 26h80" stroke="var(--line)" stroke-width="2" stroke-dasharray="3 4" fill="none"/></svg>`;
  const mn = Math.min(...vals, 50), mx = Math.max(...vals, 100), pts = vals.map((v, i) => [2 + i * 80 / (vals.length - 1), 32 - (v - mn) / ((mx - mn) || 1) * 28]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  return `<svg class="spark" viewBox="0 0 84 36"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L82 36L2 36Z" fill="url(#${id})"/><path d="${d}" stroke="${color}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="${color}"/></svg>`;
}
const seg = (key, opts, cls = '') => { const cur = S.seg[key] || opts[0][0]; return `<div class="seg ${cls}" role="tablist" data-seg="${key}">${opts.map(([v, l]) => `<button role="tab" aria-selected="${v === cur}" data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`; };
const secH = (t, cnt, link) => `<div class="sec-h"><h2>${t}${cnt != null ? ` <span class="cnt">${cnt}</span>` : ''}</h2>${link ? `<button class="link" data-go="${link[0]}">${link[1]}</button>` : ''}</div>`;
const emptyBox = (title, msg, img = 'empty_state_800x600.svg') => `<div class="glass empty in"><img src="/img/${img}" alt=""><b>${esc(title)}</b><p>${esc(msg)}</p></div>`;
const skel = (n, h = 64) => Array.from({ length: n }, () => `<div class="sk" style="height:${h}px"></div>`).join('');
function syncState() {
  const ps = (S.data && S.data.state.privateSync) || {};
  const m = { ok: ['', 'Synced ' + ago(ps.lastSynced)], requested: ['busy warn', 'Sync requested'], running: ['busy', 'Syncing…'], otp_needed: ['bad', 'Code needed'], eclass_loading: ['busy', 'Loading e-class…'], otp_expired: ['warn', 'Code expired'], error: ['bad', 'Sync failed'], idle: ['warn', 'Not synced'], needs_password: ['warn', 'Password not set'], login_blocked: ['bad', 'Login paused'] };
  return { ps, cls: (m[ps.status] || m.idle)[0], txt: (m[ps.status] || m.idle)[1] };
}
function hero({ kick, title, sub, art, extra = '', chip = true }) {
  const s = syncState();
  return `<header class="hero"><div class="orb"></div>${art ? `<img class="art" src="/img/${art}" alt="" decoding="async" onerror="this.remove()">` : ''}
  <div class="top">${chip ? `<button class="chip ${s.cls}" data-act="syncsheet"><span class="dot"></span>${esc(s.txt)}</button>` : '<span></span>'}<button class="iconbtn ${S.loading ? 'spinning' : ''}" data-act="refresh" aria-label="Refresh">${I.refresh}</button></div>
  ${kick ? `<div class="kick">${kick}</div>` : ''}<h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}${extra}</header>`;
}
function banners() {
  const s = syncState(); let h = '';
  const otpLeft = s.ps.otpExpiresAt ? Date.parse(s.ps.otpExpiresAt) - Date.now() : 1;
  const ec = (S.data && S.data.eclass) || {};
  if (S.data && ec.connected === false && !['otp_needed', 'otp_expired', 'running', 'requested'].includes(s.ps.status)) {
    const expired = !!ec.expired;
    h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${expired ? 'Reconnect e-class' : 'Connect e-class'}</b><span>${expired ? 'Your e-class session ended. Connect again to keep assignments up to date.' : 'Connect once to get assignments, course notices and files in English.'}</span></div><button class="act" data-act="eclassconnect">Connect</button></div>`;
  }
  if (s.ps.status === 'otp_expired' || (s.ps.status === 'otp_needed' && otpLeft <= 0)) h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>Code request expired</b><span>${S.data && S.data.sync && S.data.sync.due === false ? 'A new one is possible after ' + new Date(Date.parse(s.ps.nextAllowedAt || 0)).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) + ' KST.' : 'Ask for a new Authenticator code request.'}</span></div><button class="act" data-act="eclassconnect">Request new code</button></div>`;
  else if (s.ps.status === 'otp_needed') h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${/one more code/i.test(s.ps.message || '') ? 'Code accepted' : 'E-class needs a code'}</b><span>${/one more code/i.test(s.ps.message || '') ? 'E-class asks for one more code. Wait for the next code, then enter it.' : 'Type the 6-digit Google Authenticator code for Kyungsung e-class.'} <span id="otpcd" data-exp="${esc(s.ps.otpExpiresAt || '')}"></span></span><div style="display:flex;gap:8px;margin-top:8px"><input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" aria-label="E-class code" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1.5px solid var(--color-line);background:var(--color-surface);color:inherit;font:700 16px/20px var(--font-sans);letter-spacing:4px"><button class="act" data-act="otp">Verify</button></div></div></div>`;
  const errB = (title, msg, act) => `<div class="banner danger in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${title}</b>${msg ? `<span class="clamp2">${esc(msg)}</span>` : ''}</div>${act || ''}</div>`;
  if (s.ps.status === 'error') h += errB('Last sync failed', s.ps.message, '<button class="act" data-act="refreshdata">Retry</button>');
  if (S.err) h += errB("Couldn't refresh", S.err + ' · showing saved data', '<button class="act" data-act="refreshdata">Retry</button>');
  return h;
}
function classRow(c, i, live) {
  const col = D().C.color(c.name); const n = D().now;
  const prog = live && c.s != null && c.e ? Math.max(0, Math.min(100, (n.mins - c.s) / (c.e - c.s) * 100)) : null;
  return `<div role="button" tabindex="0" class="row ${live ? 'live' : ''} in" style="animation-delay:${i * 40}ms" data-cls="${esc(c.id)}"><span class="stripe" style="background:${col};color:${col}"></span><div class="time">${fmtMin(c.s) || esc(c.start)}<small>${fmtMin(c.e) || esc(c.end || '')}</small>${live ? '<span class="nowpill">NOW</span>' : ''}</div><div class="bd"><div class="t">${esc(c.name)}</div><div class="s">${esc([c.room && roomText(c.room), c.professor].filter(Boolean).join(' · ') || 'Room TBA')}</div>${prog != null ? `<div class="prog"><i style="width:${prog}%"></i></div>` : ''}</div><button class="mailbtn" data-mail="${esc(c.name)}" aria-label="Email professor">${I.mail}</button></div>`;
}
function dlRow(it, i) {
  const col = D().C.color(it.course);
  return `<button class="row in" style="animation-delay:${i * 40}ms" ${it.type === 'assignment' ? 'data-asg' : 'data-id'}="${esc(it.tab)}::${esc(it.id)}"><span class="stripe" style="background:${col};color:${col}"></span><div class="bd"><div class="t">${esc(it.title)}</div><div class="s">${esc(it.course || LABEL[it.tab])} · ${esc(fmtDue(it.l.d))}</div></div><span class="badge ${it.l.level}">${it.l.ms < 0 ? 'Overdue' : esc(it.l.txt)}</span></button>`;
}
function noteRow(it, i) {
  const right = it.type === 'grade' && it.score ? `<div class="grade">${esc(it.score)}</div>` : isNew(it) ? '<span class="newdot" aria-label="New"></span>' : '';
  return `<button class="row in" style="animation-delay:${Math.min(i, 10) * 30}ms" data-id="${esc(it.tab)}::${esc(it.id)}"><div class="ic"><img src="/img/${ICON[it.tab]}" alt=""></div><div class="bd"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || LABEL[it.tab], shortDate(it.date)].filter(Boolean).join(' · '))}</div></div>${right}</button>`;
}

// ---------- views ----------
const greet = () => { const h = Math.floor(D().now.mins / 60); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
function weekOfTerm(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const y = +parts.find(x => x.type === 'year').value, m = +parts.find(x => x.type === 'month').value, d = +parts.find(x => x.type === 'day').value;
  const cur = Date.UTC(y, m - 1, d);
  const start = m >= 8 ? Date.UTC(y, 7, 31) : Date.UTC(y, 2, 2);
  const week = Math.max(1, Math.min(16, Math.floor((cur - start) / 6048e5) + 1));
  return { week, total: 15, label: m >= 8 ? 'Fall' : 'Spring' };
}

function dayNum(dk) {
  const map = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date());
  const y = +parts.find(x => x.type === 'year').value, m = +parts.find(x => x.type === 'month').value, d = +parts.find(x => x.type === 'day').value;
  const wd = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[parts.find(x => x.type === 'weekday').value] ?? 0;
  const cur = new Date(Date.UTC(y, m - 1, d));
  cur.setUTCDate(cur.getUTCDate() + ((map[dk] ?? 0) - wd));
  return cur.getUTCDate();
}
const HOME_ILLO = `<svg class="illo" width="120" height="96" viewBox="0 0 200 160" fill="none" aria-hidden="true"><circle cx="150" cy="40" r="40" fill="#fff" opacity=".12"/><rect x="58" y="58" width="96" height="70" rx="14" fill="#fff"/><rect x="58" y="58" width="96" height="20" rx="10" fill="var(--color-accent-mint)"/><rect x="58" y="68" width="96" height="10" fill="var(--color-accent-mint)"/><rect x="70" y="88" width="22" height="12" rx="3" fill="var(--color-brand-violet)"/><rect x="96" y="88" width="22" height="12" rx="3" fill="var(--color-brand-tint)"/><rect x="122" y="88" width="22" height="12" rx="3" fill="var(--color-brand-pink)"/><rect x="70" y="106" width="22" height="12" rx="3" fill="var(--color-brand-tint)"/><rect x="96" y="106" width="22" height="12" rx="3" fill="var(--color-warning)"/><path d="M30 120 60 30l30 90Z" fill="var(--color-warning)"/><circle cx="60" cy="58" r="9" fill="var(--color-bg)" opacity=".2"/><circle cx="168" cy="118" r="14" fill="var(--color-brand-pink)"/></svg>`;
const ICO = {
  doc: '<svg viewBox="0 0 24 24"><path d="M14 3H6.5A2.5 2.5 0 0 0 4 5.5v13A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 21h4"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.3-4.8L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.8L20 16"/><path d="M20 20.5V16h-4.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  qr: '<svg viewBox="0 0 24 24"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM16 16h2v2h-2zM18 18h2v2h-2zM14 18h2v2h-2z"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 20a5 5 0 0 1 6-5"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M5 4v16M5 4h14l-3 5 3 5H5"/></svg>',
  grades: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3.5 2.5 20h19Z"/><path d="M12 10v4.5M12 17.5v.1"/></svg>',
};
const tileIcon = (name, tint) => `<span class="tile ${tint}"><span class="ic">${ICO[name] || ICO.doc}</span></span>`;
function dueBadge(it) {
  const l = it && it.l; if (!l) return ['tint-info', ''];
  if (l.ms < 0) return ['tint-danger', 'Overdue'];
  if (l.ms < 864e5) return ['tint-danger', l.ms < 12 * 36e5 ? (l.txt || 'Today') : '1 day'];
  const days = Math.ceil(l.ms / 864e5);
  return [days <= 3 ? 'tint-warning' : 'tint-info', days === 1 ? '1 day' : days + ' days'];
}
function pageHead({ title, sub, back, extra = '', refresh = true }) {
  const backBtn = back ? `<button type="button" class="ph-back" data-act="navback" aria-label="Back">‹</button>` : '';
  const spin = (S.loading || (S.refresh && S.refresh.busy)) ? ' spinning' : '';
  const ref = refresh ? `<button class="iconbtn${spin}" data-act="refreshdata" aria-label="Refresh my data">${I.refresh}</button>` : '<span style="width:44px"></span>';
  return `<header class="pagehead"><div class="ph-in">${backBtn}<div class="ph-titles"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${ref}</div>${extra}</header>`;
}
const VIEWS = {
  home() {
    const d = D(); const name = studentName('Student');
    const nx = d.next; const wk = weekOfTerm();
    const dateStr = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Seoul', weekday: 'short', day: 'numeric', month: 'short' });
    const due7 = d.dl.filter(x => x.l.ms > 0 && x.l.ms < 7 * 864e5);
    const P = d.perf;
    const spin = (S.loading || (S.refresh && S.refresh.busy)) ? ' spinning' : '';
    let nextCard = '';
    if (S.loading && !S.data) nextCard = `<div class="next"><div class="sk" style="height:56px;flex:1;background-color:color-mix(in srgb,var(--color-on-brand) 14%,transparent)"></div></div>`;
    else if (nx) {
      const cd = nx.live ? Math.max(0, nx.e - d.now.mins) : nx.inMin;
      const when = nx.live ? 'In class now' : (cd < 120 ? 'in ' + Math.max(1, Math.round(cd)) + ' min' : (nx.off === 0 ? 'today' : DNAME[nx.dk]));
      nextCard = `<button class="next" data-cls="${esc(nx.id)}" style="width:calc(100% - 40px);text-align:left;color:var(--color-on-brand)"><div class="l"><div class="k" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Next class · ${esc(when)}</span>${nx.room ? `<span class="room">${esc(roomText(nx.room))}</span>` : ''}</div><div class="n">${esc(nx.name)}</div><div class="m">${fmtMin(nx.s)} – ${fmtMin(nx.e)}${nx.professor ? ' · ' + esc(nx.professor) : ''}</div></div></button>`;
    }
    const hero = `<header class="home-hero"><span class="blob b1"></span><span class="blob b2"></span>
      <button class="iconbtn${spin}" data-act="refreshdata" aria-label="Refresh my data" style="position:absolute;top:calc(10px + var(--tg-safe-top,0px));right:16px;z-index:2">${I.refresh}</button>
      <div class="hero-in"><div class="col g1"><span class="kicker">${esc(greet())},</span><h1>${esc(name)} 👋</h1><p class="sub">${esc(dateStr)} · Week ${wk.week} of ${wk.total}</p></div>${HOME_ILLO}</div>${nextCard}</header>`;
    const gpa = P.gpa != null ? P.gpa.toFixed(2) : (P.avg != null ? pct(P.avg) : '—');
    const att = pct(P.attAvg);
    const stats = `<div class="statrow">
      <button class="statc" data-go="perf"><span class="sm">GPA</span><span class="h3 gpa">${esc(gpa)}</span></button>
      <button class="statc" data-go="more:attendance"><span class="sm">Attendance</span><span class="h3 att">${esc(att === '—' ? '—' : att)}</span></button>
      <button class="statc" data-go="more:assignments"><span class="sm">Due this week</span><span class="h3 due">${due7.length}</span></button>
    </div>`;
    const upcoming = d.dl.filter(x => x.l.ms > -864e5).slice(0, 3);
    const dueCard = `<div class="card tight"><div class="card-h"><span class="title">Due soon</span><button class="link" data-go="more:assignments">See all</button></div>
      ${S.loading && !S.data ? `<div class="wrap" style="padding:8px 16px 16px">${skel(2, 56)}</div>` : upcoming.length ? upcoming.map(it => { const [tint, tx] = dueBadge(it); return `<button class="lrow" ${it.type === 'assignment' ? 'data-asg' : 'data-id'}="${esc(it.tab)}::${esc(it.id)}">${tileIcon('doc', tint)}<div class="main"><div class="t">${esc(it.title)}</div><div class="s">${esc(it.course || LABEL[it.tab] || '')} · ${esc(fmtDue(it.l.d))}</div></div><span class="badge ${tint}">${esc(tx)}</span></button>`; }).join('') : `<div class="empty-card"><div class="h3">Nothing due. Nice!</div><p>New assignments show up here after you connect e-class and refresh.</p></div>`}</div>`;
    const nn = notices().filter(isNew).slice(0, 3);
    const allN = nn.length ? nn : notices().slice(0, 3);
    const newCard = `<div class="card tight"><div class="card-h"><span class="title">New for you</span>${nn.length ? `<span class="badge tint-brand">${nn.length} new</span>` : `<button class="link" data-go="updates">See all</button>`}</div>
      ${S.loading && !S.data ? `<div class="wrap" style="padding:8px 16px 16px">${skel(2, 56)}</div>` : allN.length ? allN.map(it => `<button class="lrow" data-id="${esc(it.tab)}::${esc(it.id)}">${tileIcon('bell', 'tint-info')}<div class="main"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || LABEL[it.tab], it.tr ? 'Translated from Korean' : '', shortDate(it.date)].filter(Boolean).join(' · '))}</div></div><span class="ic chev">${ICO.chev}</span></button>`).join('') : `<div class="empty-card"><p>Notices from the portal and e-class land here.</p></div>`}</div>`;
    return hero + stats + banners() + `<div class="stack">${dueCard}${inviteHomeCard()}${newCard}<button class="btn ghost full" data-act="refreshdata" style="color:var(--color-brand-text)">Refresh my data</button></div>`;
  },

  timetable() {
    const d = D(); if (!S.seg.tt) S.seg.tt = 'day'; const mode = S.seg.tt || 'day';
    const days = ['mon', 'tue', 'wed', 'thu', 'fri'].concat(d.tt.some(c => c.dk === 'sat') ? ['sat'] : []).concat(d.tt.some(c => c.dk === 'sun') ? ['sun'] : []);
    if (!S.ttDay) S.ttDay = days.includes(d.now.day) ? d.now.day : days[0];
    const credits = d.perf.rows.reduce((a, r) => a + (r.credits || 0), 0);
    const h = pageHead({ title: 'Timetable', sub: `${d.C.list.length ? new Set(d.tt.map(c => L.norm(c.name))).size : 0} courses · ${d.tt.length} sessions a week${credits ? ' · ' + credits + ' credits' : ''}`, extra: `<div style="margin-top:12px">${seg('tt', [['day', 'Day'], ['week', 'Week']])}</div>` });
    if (S.loading && !S.data) return h + `<div class="stack">${skel(1, 420)}</div>`;
    if (!d.tt.length) return h + `<div class="stack"><div class="card empty-card"><div class="h3">No timetable yet</div><p>Your timetable appears after you sign in and tap Refresh my data.</p><button class="btn btn-primary" data-act="refreshdata">Refresh my data</button></div></div>`;
    if (mode === 'day') {
      const list = d.tt.filter(c => c.dk === S.ttDay).slice().sort((a, b) => (a.s ?? 0) - (b.s ?? 0)); const nx = d.next;
      const nowK = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Seoul', month: 'long' });
      const head = pageHead({ title: nowK, sub: 'Fall term timetable', extra: `<div class="daystrip" style="margin-top:12px">${days.map(k => { const dt = /* label is weekday name; number from today offset */ ''; return `<button data-day="${k}" class="${k === S.ttDay ? 'on' : ''}"><span>${DNAME[k]}</span><b>${dayNum(k)}</b></button>`; }).join('')}</div><div style="margin-top:12px">${seg('tt', [['day', 'Day'], ['week', 'Week']])}</div>` });
      let rows = '';
      for (let i = 0; i < list.length; i++) {
        const c = list[i], next = list[i + 1];
        const live = nx && nx.live && nx.id === c.id;
        rows += `<button class="tt-row" data-cls="${esc(c.id)}" style="width:100%;background:none;padding:0;margin-top:10px"><div class="tt-time"><b>${fmtMin(c.s) || esc(c.start || '')}</b><span>${fmtMin(c.e) || esc(c.end || '')}</span></div><div class="tt-card${live ? ' now' : ''}" style="--c:${d.C.color(c.name)}"><div class="row-x between"><span class="nm">${esc(c.name)}</span>${live ? '<span class="badge tint-mint">Now</span>' : ''}</div><span class="md">${esc([c.room && roomText(c.room), c.professor].filter(Boolean).join(' · ') || 'Room TBA')}</span></div></button>`;
        if (next && c.e != null && next.s != null && next.s - c.e >= 60) {
          const gap = next.s - c.e; const hh = Math.floor(gap / 60), mm = gap % 60;
          rows += `<div class="lunch">Break · ${hh ? hh + ' h ' : ''}${mm ? mm + ' min' : ''}</div>`;
        }
      }
      const empty = `<div class="card empty-card"><div class="h3">Free day</div><p>No classes on ${DNAME[S.ttDay]}.</p></div>`;
      return head + `<div class="stack">${S.loading && !S.data ? skel(4, 80) : (list.length ? rows : empty)}</div>`;
    }
    const st = Math.floor(Math.min(...d.tt.map(c => c.s ?? 540)) / 60), en = Math.ceil(Math.max(...d.tt.map(c => c.e ?? (c.s ?? 540) + 75)) / 60);
    const PX = 52, H = (en - st) * PX + 8, y = m => (m / 60 - st) * PX + 8;
    const hrs = Array.from({ length: en - st + 1 }, (_, i) => st + i);
    let html = `<div class="glass grid in" style="--cols:${days.length}"><div class="hd"></div>${days.map(k => `<div class="hd ${k === d.now.day ? 'today' : ''}">${DNAME[k]}</div>`).join('')}`;
    html += `<div class="hrs" style="height:${H + 12}px">${hrs.map(hh => `<span style="top:${(hh - st) * PX + 8}px">${hh}</span>`).join('')}</div>`;
    html += days.map(k => `<div class="col ${k === d.now.day ? 'today' : ''}" style="height:${H + 12}px">${hrs.map(hh => `<div class="hl" style="top:${(hh - st) * PX + 8}px"></div>`).join('')}${d.tt.filter(c => c.dk === k).map((c, i) => { const s = c.s ?? 540, e = c.e ?? s + 75; return `<button class="blk in" data-cls="${esc(c.id)}" style="--c:${d.C.color(c.name)};top:${y(s) + 1}px;height:${Math.max(28, y(e) - y(s) - 2)}px;animation-delay:${i * 50}ms"><span>${esc(shortCourse(c.name))}</span>${y(e) - y(s) > 54 ? `<small>${esc(c.room ? roomText(c.room) : '')}</small>` : ''}</button>`; }).join('')}</div>`).join('');
    const nm = d.now.mins; const ti = days.indexOf(d.now.day);
    if (ti >= 0 && nm >= st * 60 && nm <= en * 60) html += `<div class="nowline" style="top:${38 + y(nm)}px"></div>`;
    html += '</div>';
    const legend = `<div class="chips" style="margin-top:12px">${d.C.list.filter(c => d.tt.some(t => L.norm(t.name) === c.k || d.C.find(t.name) === c)).map(c => `<span class="mini" style="display:inline-flex;align-items:center;gap:6px"><i style="width:8px;height:8px;border-radius:50%;background:${c.color}"></i>${esc(c.name)}</span>`).join('')}</div>`;
    return h + `<div class="wrap"><section class="sec">${html}${legend}</section></div>`;
  },

  perf() {
    const P = D().perf;
    const term = P.term ? P.term.replace('-', ' · ') : (weekOfTerm().label + ' ' + new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Seoul', year: 'numeric' }));
    const gpa = P.gpa != null ? P.gpa.toFixed(2) : '—';
    const credits = P.rows.reduce((a, r) => a + (r.credits || 0), 0) || P.earned || 0;
    const head = pageHead({ title: 'Grades', sub: term });
    if (S.loading && !S.data) return head + `<div class="stack">${skel(3, 150)}</div>`;
    if (!P.rows.length) return head + `<div class="stack"><div class="card empty-card"><div class="h3">No grades yet</div><p>Grades show up here after you sign in and refresh your data.</p><button class="btn full" data-act="refreshdata">Refresh my data</button></div></div>`;
    const hero = `<div class="gpa-hero"><span class="kicker">Semester GPA</span><div class="row-x between" style="align-items:flex-end"><span class="big">${esc(gpa)}${P.gpa != null ? '<small> / 4.5</small>' : ''}</span>${P.gpaHist && P.gpaHist.length >= 2 ? `<span class="badge" style="background:var(--color-on-brand);color:var(--color-success)">${(P.gpaHist.at(-1).gpa - P.gpaHist.at(-2).gpa) >= 0 ? '▲' : '▼'} ${Math.abs(P.gpaHist.at(-1).gpa - P.gpaHist.at(-2).gpa).toFixed(2)}</span>` : ''}</div><div class="meta"><span>${credits} credits</span>${P.cumGpa != null ? `<span>Cumulative ${P.cumGpa.toFixed(2)}</span>` : ''}<span>${P.rows.length} courses</span></div></div>`;
    const letter = r => {
      if (r.total && r.total.label) return r.total.label;
      if (r.pct != null) return String(Math.round(r.pct));
      if (r.attPct != null) return 'Att ' + Math.round(r.attPct) + '%';
      return 'Not graded yet';
    };
    const letterCls = r => (r.total && r.total.label) || r.pct != null ? 'h3' : 'grade-empty';
    const tintFor = r => { const p = r.pct; if (p == null) return 'tint-brand'; if (p >= 90) return 'tint-success'; if (p >= 80) return 'tint-info'; if (p >= 70) return 'tint-warning'; return 'tint-danger'; };
    const rows = P.rows.slice().sort(sorter(S.sort));
    const list = `<div class="card tight"><div class="card-h"><span class="title">Courses</span><span class="sm">Updated ${esc(ago((S.data && S.data.state.privateSync || {}).lastSynced))}</span></div>
      ${rows.map(r => `<button class="lrow" data-course="${esc(r.key)}">${tileIcon('grades', tintFor(r))}<div class="main"><div class="t">${esc(r.name)}</div><div class="s">${esc([r.credits ? r.credits + ' cr' : '', r.total && r.total.raw ? r.total.raw : (r.pct != null ? Math.round(r.pct) + '/100' : '')].filter(Boolean).join(' · ') || 'Course')}</div></div><span class="${letterCls(r)}" style="color:var(--color-brand-text);font-size:${letter(r) === 'Not graded yet' ? '11px' : ''};max-width:7.5rem;text-align:right">${esc(letter(r))}</span></button>`).join('')}</div>`;
    const flags = [];
    if (P.best) flags.push(`<button class="flag g" data-course="${esc(P.best.key)}">▲ Best · ${esc(P.best.name)} ${Math.round(P.best.pct)}</button>`);
    if (P.weakest && P.weakest !== P.best) flags.push(`<button class="flag b" data-course="${esc(P.weakest.key)}">▼ Weakest · ${esc(P.weakest.name)} ${Math.round(P.weakest.pct)}</button>`);
    P.atRisk.forEach(r => flags.push(`<button class="flag r" data-course="${esc(r.key)}">⚠ ${esc(r.name)} · ${esc(r.risk.join(', '))}</button>`));
    return head + `<div class="stack">${hero}${flags.length ? `<div class="flags">${flags.join('')}</div>` : ''}${list}${history(P)}</div>`;
  },

  updates() {
    const t = S.seg.up || 'all'; const a = all();
    const src = { all: notices(), eclass: a.eclass.filter(i => i.type !== 'timetable'), portal: a.portal.filter(i => !['timetable'].includes(i.type)), campus: [...a.news, ...a.scholar, ...a.jobs], news: a.news, scholar: a.scholar, jobs: a.jobs }[t] || [];
    const q = S.q.toLowerCase(); const items = src.filter(it => !q || (it.title + ' ' + (it.course || '') + ' ' + (it.label || '')).toLowerCase().includes(q));
    const newN = notices().filter(isNew).length;
    const ec = (S.data && S.data.eclass) || {};
    const head = pageHead({ title: 'Updates', sub: 'Notices from portal & e-class', extra: `<div class="chips-row" style="margin-top:12px" data-seg="up">${[['all', 'All'], ['portal', 'Portal'], ['eclass', 'E-class'], ['campus', 'Campus']].map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div><label class="search" style="margin-top:12px">${I.search}<input id="q" type="search" placeholder="Search titles, courses…" value="${esc(S.q)}" aria-label="Search"></label>` });
    let body;
    if (t === 'eclass' && S.data && ec.connected === false) {
      body = `<div class="card empty-card"><div class="h3">E-class isn't connected</div><p>Connect once to get course notices and assignments here, in English.</p><button class="btn full" data-act="eclassconnect">Connect e-class</button></div>`;
    } else if (S.loading && !S.data) body = skel(6);
    else if (!items.length) body = `<div class="card empty-card"><div class="h3">${q ? 'No matches' : 'Nothing here yet'}</div><p>${q ? 'Try a different word.' : 'New posts appear here automatically.'}</p></div>`;
    else body = `<div class="card tight">${items.slice(0, 80).map(it => `<button class="lrow" data-id="${esc(it.tab)}::${esc(it.id)}">${tileIcon('bell', isNew(it) ? 'tint-brand' : 'tint-info')}<div class="main"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || LABEL[it.tab], it.tr ? 'Translated' : '', shortDate(it.date)].filter(Boolean).join(' · '))}</div></div>${isNew(it) ? '<span class="badge tint-brand">New</span>' : `<span class="ic chev">${ICO.chev}</span>`}</button>`).join('')}</div>`;
    return head + `<div class="stack">${newN && t === 'all' && !q ? `<div class="sm" style="padding:0 4px">${newN} new in the last 48 hours</div>` : ''}${body}</div>`;
  },

  more() {
    if (S.sub === 'ai') S.sub = null;
    if (S.sub && SUBS[S.sub]) return SUBS[S.sub]();
    if (S.sub && SUBS_EXTRA[S.sub]) return SUBS_EXTRA[S.sub]();
    const d = D(); const s = syncState();
    const a = asgs(); const todo = a.filter(x => x.todo).length;
    const ec = (S.data && S.data.eclass) || {};
    const connected = !!ec.connected;
    const row = (go, icon, tint, title, sub, right = '') => `<button class="lrow" ${go.startsWith('act:') ? `data-act="${go.slice(4)}"` : go.includes(':') ? `data-go="${go}"` : `data-sub="${go}"`}>${tileIcon(icon, tint)}<div class="main"><div class="t">${title}</div><div class="s">${sub}</div></div>${right || `<span class="ic chev">${ICO.chev}</span>`}</button>`;
    const head = pageHead({ title: 'More', sub: 'Assignments, account and refresh' });
    return head + banners() + `<div class="stack">
      ${inviteMoreCard()}
      <div class="card tight more-list">
        ${row('act:eclassconnect', 'link', connected ? 'tint-success' : 'tint-warning', connected ? 'Reconnect e-class' : 'Connect e-class', connected ? 'Connected · tap to reconnect with a new code' : 'One Authenticator code unlocks assignments and notices', connected ? '<span class="badge tint-success">On</span>' : '<span class="badge tint-warning">Off</span>')}
        ${row('act:refreshdata', 'refresh', 'tint-brand', 'Refresh my data', s.txt || 'Pull portal, e-class and campus boards now')}
      </div>
      <div class="card tight more-list">
        ${row('assignments', 'doc', 'tint-brand', 'Assignments', a.length ? `${todo} to do · ${a.filter(x => x.over).length} overdue` : 'From e-class')}
        ${row('attendance', 'user', 'tint-mint', 'Attendance', pct(d.perf.attAvg) + ' overall')}
        ${row('calendar', 'cal', 'tint-info', 'Academic calendar', 'Month view')}
        ${row('deadlines', 'book', 'tint-warning', 'Deadlines', d.dl.filter(x => x.l.ms > 0).length + ' open')}
      </div>
      <div class="card tight more-list">
        ${row('account', 'user', 'tint-info', 'Account & privacy', 'Data, sign out, delete')}
        ${row('settings', 'gear', 'tint-warning', 'Settings', (S.data && S.data.state.paused) ? 'Alerts paused' : 'Alerts on')}
        ${row('contacts', 'mail', 'tint-danger', 'Contacts & email', 'Professors · offices')}
        ${row('about', 'flag', 'tint-brand', 'About', 'Unofficial student-made app')}
      </div>
      <p class="unoff">${UNOFFICIAL}</p>
    </div>`;
  },

};
function history(P) {
  if (!P.gpaHist || !P.gpaHist.length) return '';
  const mx = 4.5, bars = P.gpaHist.map((g, i) => `<div class="gb"><b>${g.gpa.toFixed(2)}</b><i style="height:${Math.max(8, g.gpa / mx * 100)}%;animation-delay:${i * 60}ms"></i><small>${esc(g.term.replace(/^20/, "'"))}</small></div>`).join('');
  const byT = {}; (P.transcript || []).forEach(t => (byT[t.term] = byT[t.term] || []).push(t));
  const terms = Object.keys(byT).sort().reverse();
  return `<section class="sec">${secH('GPA history', null)}<div class="glass pad in"><div class="gbars">${bars}</div><div class="gfoot"><span>Cumulative <b>${P.cumGpa != null ? P.cumGpa.toFixed(2) : '—'}</b> / 4.5</span><span>${P.earned || 0} credits</span></div></div></section>
  ${terms.length ? `<section class="sec">${secH('Transcript', P.transcript.length)}<div class="gap8">${terms.map((t, i) => `<details class="glass tr in" ${i === 0 ? 'open' : ''}><summary><b>${esc(t.replace('-', ' · term '))}</b><span>${byT[t].length} courses${(P.gpaHist.find(g => g.term === t) || {}).gpa ? ' · GPA ' + P.gpaHist.find(g => g.term === t).gpa.toFixed(2) : ''}</span></summary><div class="rows">${byT[t].map(c => `<div class="row"><div class="bd"><div class="t">${esc(c.title)}</div><div class="s">${c.credits ? c.credits + ' credits' : ''}</div></div><div class="grade g-${(c.sc && c.sc.gp != null ? (c.sc.gp >= 4 ? 'a' : c.sc.gp >= 3 ? 'b' : 'c') : 'p')}">${esc(c.score)}</div></div>`).join('')}</div></details>`).join('')}</div></section>` : ''}`;
}
const sorter = k => ({ name: (a, b) => a.name.localeCompare(b.name), score: (a, b) => (b.pct ?? -1) - (a.pct ?? -1), att: (a, b) => (a.attPct ?? 101) - (b.attPct ?? 101), missing: (a, b) => b.missing.length - a.missing.length, done: (a, b) => (b.done / (b.asg.length || 1)) - (a.done / (a.asg.length || 1)) }[k] || ((a, b) => 0));

function calendar(events) {
  const now = new Date(Date.now() + 9 * 36e5); if (!S.calMonth) S.calMonth = now.toISOString().slice(0, 7);
  const [Y, M] = S.calMonth.split('-').map(Number); const first = new Date(Date.UTC(Y, M - 1, 1)); const startDow = (first.getUTCDay() + 6) % 7; const days = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  const today = now.toISOString().slice(0, 10); const sel = S.calSel || today;
  const by = {}; events.forEach(e => (by[e.date] = by[e.date] || []).push(e));
  let cells = ''; for (let i = 0; i < startDow; i++) cells += '<span></span>';
  for (let dd = 1; dd <= days; dd++) { const ds = `${Y}-${String(M).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; const ev = by[ds] || []; cells += `<button data-cal="${ds}" class="${ds === today ? 'td' : ''} ${ds === sel ? 'sel' : ''}">${dd}<span class="ds">${ev.slice(0, 3).map(e => `<i style="background:${e.color}"></i>`).join('')}</span></button>`; }
  const label = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { html: `<div class="glass pad in"><div class="calh"><button data-calm="-1" aria-label="Previous month">${I.l}</button><b>${label}</b><button data-calm="1" aria-label="Next month">${I.r}</button></div><div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(w => `<span class="w">${w}</span>`).join('')}${cells}</div></div>`, sel, list: by[sel] || [] };
}
const kdate = d => new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10);
const subHero = (t, sub, art) => pageHead({ title: t, sub, back: 'More' });
let SUBS_EXTRA = {};
const SUBS = {
  deadlines() {
    const d = D(); const ev = d.dl.map(x => ({ date: kdate(x.l.d), color: d.C.color(x.course), it: x }));
    const c = calendar(ev); const open = d.dl.filter(x => x.l.ms > 0);
    const dayList = c.list.map(e => e.it);
    return subHero('Deadlines', `${open.length} open · ${d.dl.filter(x => x.l.ms < 0).length} overdue`, 'icon_eclass_256.svg') + `<div class="wrap"><section class="sec">${c.html}</section>
      <section class="sec">${secH(c.sel === kdate(new Date()) ? 'Due today' : 'Due ' + c.sel, dayList.length)}${dayList.length ? `<div class="glass rows">${dayList.map(dlRow).join('')}</div>` : `<div class="glass caught"><span class="em">☕</span><div><b>Nothing due this day</b><p>Pick a dotted day to see what's due.</p></div></div>`}</section>
      <section class="sec">${secH('All upcoming', open.length)}${open.length ? `<div class="glass rows">${open.map(dlRow).join('')}</div>` : `<div class="glass caught" data-confetti="1"><span class="em">🎉</span><div><b>You're all caught up</b><p>No open assignments.</p></div></div>`}</section></div>`;
  },
  calendar() {
    const d = D(); const ev = [];
    d.dl.forEach(x => ev.push({ date: kdate(x.l.d), color: d.C.color(x.course), it: x, kind: 'due' }));
    notices().filter(n => /학사|academic|calendar|수강|시험|exam|등록|휴강|holiday/i.test(n.title + ' ' + (n.label || ''))).forEach(n => { const dt = L.parseDate(n.date); if (dt) ev.push({ date: kdate(dt), color: '#4C8DFF', it: n }); });
    const c = calendar(ev);
    return subHero('Academic calendar', 'Deadlines and academic notices by date', 'icon_news_256.svg') + `<div class="wrap"><section class="sec">${c.html}</section><section class="sec">${secH(c.sel, c.list.length)}${c.list.length ? `<div class="glass rows">${c.list.map((e, i) => e.kind === 'due' ? dlRow(e.it, i) : noteRow(e.it, i)).join('')}</div>` : `<div class="glass caught"><span class="em">📅</span><div><b>No events</b><p>Dots mark days with deadlines or academic notices.</p></div></div>`}</section></div>`;
  },
  attendance() {
    const P = D().perf; const rows = P.rows.filter(r => r.attPct != null || r.att.length);
    return subHero('Attendance', `${pct(P.attAvg)} average across ${rows.length} courses`, 'icon_portal_256.svg') + `<div class="wrap"><section class="sec gap12">${rows.length ? rows.map((r, i) => `<button class="glass pc in" style="--c:${r.color};animation-delay:${i * 50}ms" data-course="${esc(r.key)}"><div class="h" style="align-items:center">${ring(r.attPct, 56, 6, r.color, pct(r.attPct))}<div class="nm">${esc(r.name)}<small>${r.att.length} record${r.att.length === 1 ? '' : 's'}${r.attPct != null && r.attPct < 80 ? ' · below 80%' : ''}</small></div></div>${r.att.length ? `<div class="chips">${r.att.slice(-8).map(a => `<span class="mini ${a.v === 0 ? 'r' : ''}">${esc(a.title)} · ${esc(a.status)}</span>`).join('')}</div>` : ''}</button>`).join('') : emptyBox('No attendance yet', 'Attendance shows up after your portal sync.')}</section></div>`;
  },
  sync() {
    const s = syncState(); const st = S.data ? S.data.state : {};
    const busy = ['requested', 'running'].includes(s.ps.status);
    return subHero('Sync', 'Portal & e-class are read through your LMS sync; campus boards are checked automatically', 'icon_eclass_256.svg') + banners() + `<div class="wrap"><section class="sec"><div class="glass pad"><div class="kv"><span>Portal & e-class</span><b>${esc(s.txt)}</b></div><div class="kv"><span>Last synced</span><b>${esc(ago(s.ps.lastSynced))}</b></div>${s.ps.message ? `<div class="kv"><span>Note</span><b>${esc(s.ps.message)}</b></div>` : ''}<div class="kv"><span>Campus boards</span><b>${esc(ago(st.lastCheck))}</b></div><div style="display:flex;gap:8px;margin-top:16px"><button class="btn" style="flex:1" data-act="sync" ${busy ? 'disabled' : ''}>${I.sync.replace('<svg', '<svg width="18" height="18" fill="none" stroke="#fff" stroke-width="2"')}${busy ? 'Requested' : 'Sync portal'}</button><button class="btn ghost" style="flex:1" data-act="refresh">Check boards</button></div></div></section></div>`;
  },
  settings() {
    const st = (S.data && S.data.state) || { alerts: {} };
    const sw = (on, attr) => `<span class="sw ${on ? 'on' : ''}" ${attr} role="switch" aria-checked="${on}"></span>`;
    return subHero('Settings', 'Telegram notifications', 'icon_settings_256.svg') + `<div class="wrap"><section class="sec"><div class="glass rows">
      <button class="row" data-act="pause"><div class="bd"><div class="t">All notifications</div><div class="s">${st.paused ? 'Paused' : 'On'}</div></div>${sw(!st.paused, '')}</button>
      ${Object.entries(LABEL).map(([k, l]) => `<button class="row" data-alert="${k}"><div class="ic"><img src="/img/${ICON[k]}" alt=""></div><div class="bd"><div class="t">${l}</div><div class="s">${st.alerts[k] !== false ? 'Alerts on' : 'Muted'}</div></div>${sw(st.alerts[k] !== false, '')}</button>`).join('')}
      </div></section><section class="sec">${secH('Account', null)}<div class="glass rows"><button class="row" data-act="signout"><div class="ic so">${I.user}</div><div class="bd"><div class="t" style="color:var(--red)">Sign out</div><div class="s">${esc(sessInfo())}</div></div></button></div></section><section class="sec"><div class="glass pad muted" style="font-size:13px;line-height:18px">Theme follows Telegram (${esc((tg && tg.colorScheme) || document.documentElement.dataset.theme)}).</div></section></div>`;
  },
  about() {
    return subHero('About', 'Korean Universities', 'avatar_640.svg') + `<div class="wrap"><section class="sec"><div class="glass pad" style="color:var(--tx2)">Korean Universities — a free app for international students in Korea, starting with Kyungsung University. Campus boards are read publicly; your portal and e-class data comes from your own read-only sync. It is not the official university app.</div></section><section class="sec"><div class="glass pad" style="color:var(--tx3);font-size:12px;line-height:18px">${UNOFFICIAL}<br>Built by Ali · contact through ${botHandle()}</div></section></div>`;
  },
  account() {
    if (!S.acct && !S.aLoading) { S.aLoading = 1; loadAccount().then(() => { S.aLoading = 0; render(); }); }
    const a = S.acct || {}; const ec = a.eclass || {};
    const row = (act, icon, t, s, right = '') => `<button class="row" data-act="${act}"><div class="ic">${icon}</div><div class="bd"><div class="t">${t}</div><div class="s">${s}</div></div>${right}</button>`;
    const until = ec.until ? new Date(ec.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) + ' KST' : '';
    return subHero('Account & privacy', 'Your data, your controls', 'icon_settings_256.svg') + `<div class="wrap acct">
      <section class="sec"><div class="glass pad in">
        <div class="kv"><span>Name</span><b>${esc(a.name || studentName('—'))}</b></div>
        <div class="kv"><span>Student ID</span><b>${esc(a.studentId || 'not signed in')}</b></div>
        <div class="kv"><span>Session</span><b>${esc(a.sessionExp ? 'until ' + kday(a.sessionExp) + ' KST' : sessInfo())}</b></div>
        <div class="kv"><span>Consent given</span><b>${a.consentAt ? esc(shortDate(String(a.consentAt).slice(0, 10))) : '—'}</b></div>
      </div></section>
      <section class="sec">${secH('Sign-in', null)}<div class="glass rows">
        ${row('forgetpw', I.user, 'Saved password', a.savedPassword ? 'Saved and encrypted. Used only to sync for you.' : 'Not saved. Each sync asks for it once.', a.savedPassword ? '<span class="badge ok">Saved</span>' : '<span class="badge">Not saved</span>')}
      </div><p class="note" style="margin:8px 4px 0">Forgetting the password keeps your synced data; only future syncs will ask again.</p></section>
      <section class="sec">${secH('E-class', null)}<div class="glass rows">
        ${row('eclassreconnect', I.alarm, ec.connected ? 'Reconnect e-class' : 'Connect e-class', ec.connected ? 'Connected' + (until ? ' · session until ' + esc(until) : '') : 'One Authenticator code connects your assignments and grades.', `<span class="badge ${ec.connected ? 'ok' : 'cool'}">${ec.connected ? 'On' : 'Off'}</span>`)}
        ${ec.connected ? row('eclassdisconnect', I.warn, 'Disconnect e-class', 'Delete the saved e-class session. Synced data stays.') : ''}
      </div></section>
      <section class="sec">${secH('Privacy', null)}<div class="glass rows">
        ${row('consentnotice', I.flag, 'Privacy notice', 'What is stored, where, and what is never stored.')}
        ${row('unofficial', I.flag, 'Unofficial app', UNOFFICIAL)}
      </div></section>
      <section class="sec"><div class="glass rows"><button class="row" data-act="signout"><div class="ic so">${I.user}</div><div class="bd"><div class="t">Sign out</div><div class="s">${esc(sessInfo())}</div></div></button></div></section>
      <section class="sec"><button class="btn danger full" data-act="deleteaccount">Delete my account &amp; data</button><p class="note" style="text-align:center;margin-top:8px">Erases every row the app stores for you.</p></section>
    </div>`;
  },
};

// ---------- invite friends ----------
function invData() { return S.invite || (S.data && S.data.invite) || null; }
function inviteHomeCard() {
  const v = invData(); if (!S.data || !v || !v.link) return '';
  const n = v.joined || 0;
  const line = n ? `${n} ${n === 1 ? 'friend' : 'friends'} joined${v.badge ? ' · ' + esc(v.badge) : ''}` : 'Classmates get timetable, grades and notices in English.';
  return `<div class="card invite-mini">
    <div class="im-ic">${ICO.users}</div>
    <div class="im-tx"><b>Invite classmates</b><span>${line}</span></div>
    <button class="btn-chip" data-act="inviteshare" aria-label="Share your invite on Telegram">Share</button>
    <button class="im-more" data-sub="invite" aria-label="Open invite friends">${ICO.chev || '›'}</button>
  </div>`;
}
function inviteMoreCard() {
  const v = invData(); const n = (v && v.joined) || 0;
  return `<button class="card invite-cta" data-sub="invite">
    <span class="ic-tile">${ICO.users}</span>
    <span class="cta-tx"><b>Invite friends</b><span>${n ? `${n} joined${v.badge ? ' · ' + esc(v.badge) : ''}` : 'Share one link with your class · EN + 한국어'}</span></span>
    <span class="cta-go">Share</span>
  </button>`;
}
function ladderHtml(v) {
  const MS = [[1, 'Campus starter'], [3, 'Connector'], [5, 'Ambassador'], [10, 'Captain'], [20, 'Campus legend']];
  const n = (v && v.joined) || 0;
  return `<ol class="ladder">${MS.map(([at, lab]) => {
    const on = n >= at; const next = !on && (!v.next || v.next.at === at);
    return `<li class="${on ? 'on' : ''}${next ? ' next' : ''}"><span class="dot">${on ? '✓' : at}</span><span class="lb"><b>${esc(lab)}</b><small>${at} ${at === 1 ? 'friend' : 'friends'}</small></span></li>`;
  }).join('')}</ol>`;
}
async function loadInvite(force) {
  if (S.invite && S.invite.qr && !force) return S.invite;
  try { S.invite = await api('/api/invite'); }
  catch (e) { S.invite = S.invite || (S.data && S.data.invite) || null; S.inviteErr = e.message || 'Could not load your link'; }
  return S.invite;
}
function prettyInvite(v) {
  if (!v) return '';
  return v.pretty || String(v.link || '').replace(/^https:\/\//i, '');
}
function shareInvite() {
  const v = invData(); if (!v || !v.link) { toast('Your invite link is still loading'); return; }
  hap('medium');
  const text = v.shareText || ('Hey! I\'m using Korean Universities, a free Telegram app for international students in Korea, starting with Kyungsung University.\n\nTry it:\n' + prettyInvite(v));
  // Telegram's share sheet shows text first, then the url param — so the link stays last.
  const body = text.replace(/\n(?:https:\/\/)?t\.me\/\S+\s*$/i, '').trim();
  const u = `https://t.me/share/url?url=${encodeURIComponent(v.link)}&text=${encodeURIComponent(body)}`;
  try {
    if (tg && typeof tg.shareMessage === 'function' && v.preparedId) { tg.shareMessage(v.preparedId); return; }
    if (tg && tg.openTelegramLink) { tg.openTelegramLink(u); return; }
  } catch {}
  if (navigator.share) { navigator.share({ title: 'Korean Universities', text }).catch(() => {}); return; }
  open(u, '_blank', 'noopener');
}
async function copyInvite(withText) {
  const v = invData(); if (!v || !v.link) { toast('Your invite link is still loading'); return; }
  const val = withText ? (v.shareText || prettyInvite(v)) : prettyInvite(v);
  try { await navigator.clipboard.writeText(val); hap('ok'); toast(withText ? 'Message copied — paste in KakaoTalk' : 'Link copied'); }
  catch {
    const ta = document.createElement('textarea'); ta.value = val; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(withText ? 'Message copied' : 'Link copied'); hap('ok'); } catch { toast('Copy failed — long-press the link'); } ta.remove();
  }
}
async function qrSheet() {
  const v = await loadInvite(true);
  if (!v || !v.qr) { toast('QR code unavailable right now'); return; }
  openSheet(`<div class="sh-hero"><div class="k">Invite with QR</div><h3 id="sheetTitle">Scan to join Korean Universities</h3><p>Post it on a class board, a slide, or KakaoTalk. Opens the Telegram bot.</p></div>
    <div class="qr-box" role="img" aria-label="QR code for your invite link">${v.qr}</div>
    <p class="qr-link">${esc(prettyInvite(v) || v.link)}</p>
    <div class="btnrow"><button class="btn" data-act="invitecopy">${ICO.copy}Copy link</button><button class="btn ghost" data-act="inviteshare">${ICO.share}Share</button></div>`);
}
function maybeInvitePrompt(afterSignIn) {
  try { if (localStorage.getItem('ks_invite_prompted')) return; } catch {}
  if (Q.has('shot') && !Q.has('prompt')) return;
  setTimeout(async () => {
    const v = await loadInvite(false);
    if (!v || !v.link) return;
    try { localStorage.setItem('ks_invite_prompted', String(Date.now())); } catch {}
    openSheet(`<div class="sh-hero invite-hero"><div class="k">${afterSignIn ? 'You are all set' : 'Share Korean Universities'}</div><h3 id="sheetTitle">Bring your classmates</h3><p>Your timetable and grades are synced. Friends at Kyungsung University get the same — in English, free. More universities coming.</p></div>
      <div class="inv-msg"><b>EN</b> Kyungsung timetable, grades, deadlines and campus news in English.<br><b>KO</b> 경성대 시간표·성적·과제 마감·캠퍼스 소식을 영어로.</div>
      <button class="btn full" data-act="inviteshare">${ICO.share}Share on Telegram</button>
      <div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="invitecopytext">${ICO.copy}Copy for KakaoTalk</button><button class="btn ghost" data-act="inviteqr">${ICO.qr}QR code</button></div>
      <button class="link" style="margin:14px auto 0;display:block" data-act="closesheet">Maybe later</button>`);
  }, afterSignIn ? 900 : 300);
}
function claimStartRef() {
  let raw = '';
  try { raw = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || Q.get('tgWebAppStartParam') || Q.get('ref') || Q.get('startapp') || ''; } catch {}
  if (!raw || DEMO) return;
  api('/api/invite/claim', { code: raw }).catch(() => {});
}

// ---------- contacts & email ----------
const OFFICES = [
  { id: 'o1', name: 'Academic Affairs', role: 'Registration, leave of absence, grades', email: '', office: 1 },
  { id: 'o2', name: 'International Affairs', role: 'Visa, ARC, international students', email: '', office: 1 },
  { id: 'o3', name: 'Student Support', role: 'Scholarships, student life', email: '', office: 1 },
  { id: 'o4', name: 'Kyungsung University main line', role: '051-663-4114 · ks.ac.kr', email: '', office: 1 },
];
function contacts() {
  const d = D(); const seen = new Set(); const out = [];
  priv().filter(i => i.professor).forEach(i => { const c = L.courseName(i); const k = L.norm(i.professor + c); const cc = d.C.find(c); const key = L.norm(i.professor) + (cc ? cc.k : L.norm(c)); if (seen.has(key)) return; seen.add(key); out.push({ id: 'p' + key.slice(0, 30), name: i.professor, email: i.email || '', role: c, course: c, synced: 1 }); });
  return out.concat((S.contacts || []).map(c => ({ ...c, manual: 1 })), OFFICES);
}
setInterval(() => { const el = document.getElementById('otpcd'); if (!el || !el.dataset.exp) return; const ms = Date.parse(el.dataset.exp) - Date.now(); if (ms <= 0) { if (!el.dataset.done) { el.dataset.done = 1; render(); } return; } el.textContent = `Expires in ${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0')}`; }, 1000);
async function aiSend() {
  const q = (($('#aiq') || {}).value || '').trim(); if (!q || S.aiBusy) return;
  S.ai = (S.ai || []).concat({ me: 1, t: q }); S.aiBusy = 1; render();
  try { const r = await api('/private/eclass-ai', { url: '', method: 'POST', body: { message: q } }); let t = r.body || ''; try { const j = JSON.parse(t); t = j.answer || j.message || j.content || j.text || t; } catch {} S.ai.push({ t: String(t).slice(0, 4000) || '(empty reply)' }); }
  catch (e) { S.ai.push({ t: e.message === 'no_session' || e.message === 'session_expired' ? 'E-class session ended. Sync and enter a new code.' : e.message === 'not_configured' ? 'AI tool not linked yet.' : 'Error: ' + e.message }); }
  S.aiBusy = 0; render();
}
async function loadContacts() { try { S.contacts = (await api('/api/contacts')).contacts || []; } catch { S.contacts = S.contacts || []; } }
async function saveContacts(list) { const prev = S.contacts; S.contacts = list; render(); try { S.contacts = (await api('/api/contacts', { contacts: list })).contacts; hap('ok'); toast('Contacts saved'); } catch { S.contacts = prev; hap('error'); toast('Save failed'); } render(); }
const TPL = {
  absence: { label: ['Absence notice', '결석 안내'],
    en: (c, p, n) => [`[${c}] Absence notice – ${n}`, `Dear Professor ${p},\n\nI am ${n}, a student in your ${c} class. I am writing to let you know that I will be unable to attend class on [date] because [reason].\n\nI will review the lecture materials and catch up on anything I miss. Please let me know if there is anything I should submit or prepare.\n\nThank you for your understanding.\n\nBest regards,\n${n}\n[Student ID]`],
    ko: (c, p, n) => [`[${c}] 결석 사유 안내 – ${n}`, `${p} 교수님께,\n\n안녕하세요, 교수님. ${c} 수업을 수강하고 있는 ${n}입니다.\n[날짜] 수업에 [사유]로 인해 부득이하게 결석하게 되어 미리 말씀드립니다.\n\n수업 자료를 꼼꼼히 확인하고 놓친 내용을 보충하겠습니다. 제출하거나 준비해야 할 것이 있으면 알려주시면 감사하겠습니다.\n\n감사합니다.\n${n} 올림\n[학번]`] },
  question: { label: ['Assignment question', '과제 질문'],
    en: (c, p, n) => [`[${c}] Question about [assignment] – ${n}`, `Dear Professor ${p},\n\nI am ${n} from your ${c} class. I have a question about [assignment name].\n\n[Your question]\n\nCould you please clarify this when you have time? Thank you very much.\n\nBest regards,\n${n}\n[Student ID]`],
    ko: (c, p, n) => [`[${c}] [과제명] 관련 질문 – ${n}`, `${p} 교수님께,\n\n안녕하세요, 교수님. ${c} 수업을 수강하고 있는 ${n}입니다.\n[과제명]과 관련하여 여쭤보고 싶은 점이 있어 연락드립니다.\n\n[질문 내용]\n\n바쁘시겠지만 답변해 주시면 감사하겠습니다.\n\n감사합니다.\n${n} 올림\n[학번]`] },
  meeting: { label: ['Meeting request', '면담 요청'],
    en: (c, p, n) => [`[${c}] Meeting request – ${n}`, `Dear Professor ${p},\n\nI am ${n} from your ${c} class. I would like to ask for a short meeting to discuss [topic].\n\nI am available on [day/time options]. I am happy to adjust to your schedule, whether during office hours or online.\n\nThank you for your time.\n\nBest regards,\n${n}\n[Student ID]`],
    ko: (c, p, n) => [`[${c}] 면담 요청 – ${n}`, `${p} 교수님께,\n\n안녕하세요, 교수님. ${c} 수업을 수강하고 있는 ${n}입니다.\n[주제]에 대해 상담드리고 싶어 면담을 요청드립니다.\n\n저는 [가능한 요일/시간]에 가능하며, 교수님 일정에 맞추어 오피스아워나 온라인으로도 괜찮습니다.\n\n시간 내어 주셔서 감사합니다.\n${n} 올림\n[학번]`] },
};
function applyTpl(tpl, lang) {
  const m = S.mail; m.tpl = tpl; m.lang = lang; if (!tpl) return;
  const n = studentName('Student');
  const p = m.prof || (lang === 'ko' ? '' : '') || (lang === 'ko' ? '교수' : ''); const c = m.course || (lang === 'ko' ? '수업명' : 'Course');
  const pn = (m.prof || '').replace(/^prof(essor)?\.?\s*/i, '') || (lang === 'ko' ? '' : '[name]');
  [m.subject, m.body] = TPL[tpl][lang](c, lang === 'ko' ? (pn ? pn : '') : pn, n);
  if (lang === 'ko' && !pn) m.body = m.body.replace(/^ 교수님께/, '교수님께');
}
function compose({ course, contact } = {}) {
  const cs = contacts(); let c = contact;
  if (!c && course) { const cc = D().C.find(course); c = cs.find(x => !x.office && x.course && cc && D().C.find(x.course) === cc); }
  S.mail = { to: (c && c.email) || '', prof: c && !c.office ? c.name : '', course: (c && c.course) || course || '', subject: '', body: '', tpl: null, lang: 'en' };
  if (course || (c && !c.office)) applyTpl('absence', 'ko');
  go('more', 'compose');
}
function mailAct(a) {
  const m = S.mail || {}; const text = `To: ${m.to}\nSubject: ${m.subject}\n\n${m.body}`;
  if (a === 'send') {
    if (!m.to) { toast('Add the email address first'); hap('warning'); $('[data-mf=to]') && $('[data-mf=to]').focus(); return; }
    hap('medium'); const url = `mailto:${encodeURIComponent(m.to).replace(/%40/g, '@')}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
    if (tg && tg.openLink) { try { tg.openLink(url); } catch { location.href = url; } } else location.href = url;
    toast('Opening your mail app…');
  }
  if (a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { hap('ok'); toast('Copied'); }, () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Copied'); }); }
  if (a === 'share') { hap('medium'); const u = `https://t.me/share/url?url=${encodeURIComponent(m.subject || 'Email draft')}&text=${encodeURIComponent((m.to ? 'To: ' + m.to + '\n\n' : '') + m.body)}`; tg && tg.openTelegramLink ? tg.openTelegramLink(u) : open(u, '_blank', 'noopener'); }
}
function addContactSheet() {
  const f = (id, l, ph, type = 'text') => `<label class="fld"><span>${l}</span><input id="c_${id}" type="${type}" placeholder="${ph}" autocomplete="off"></label>`;
  openSheet(`<div class="sh-hero" style="--c:#FF5FA2"><div class="k">New contact</div><h3>Add a professor or office</h3><p>Saved privately to your app.</p></div><div class="gap12" style="margin-top:16px">${f('name', 'Name', 'Prof. Kim')}${f('email', 'Email', 'name@ks.ac.kr', 'email')}${f('course', 'Course', 'Data Structures')}${f('role', 'Role / note', 'Office hours Tue 3pm')}</div><button class="btn full" style="margin-top:20px" data-act="savecontact">Save contact</button>`);
}
const avatar = (n, col) => `<span class="av" style="--c:${col}">${esc((String(n).replace(/^prof(essor)?\.?\s*/i, '')[0] || '?').toUpperCase())}</span>`;
SUBS_EXTRA = {
  ai() {
    const ec = (S.data && S.data.eclass) || {}; const msgs = S.ai || [];
    const h = subHero('E-class AI', 'Ask the e-class study assistant', 'icon_eclass_256.svg');
    let body;
    if (!ec.connected) body = `<div class="glass caught"><span class="em">🔐</span><div><b>Connect e-class first</b><p>Tap Sync, then enter your Google Authenticator code when the app asks for it.</p></div></div><div style="margin-top:12px"><button class="act" data-sub="sync">Go to Sync</button></div>`;
    else if (!ec.aiConfigured) body = `<div class="glass caught"><span class="em">🛠️</span><div><b>AI tool not linked yet</b><p>E-class is connected. The AI tool's address is still being set up.</p></div></div>`;
    else body = `<div class="glass rows">${msgs.length ? msgs.map(m => `<div class="row in"><div class="bd"><div class="s">${m.me ? 'You' : 'AI'}</div><div class="t" style="white-space:pre-wrap;font-weight:${m.me ? 700 : 500}">${esc(m.t)}</div></div></div>`).join('') : `<div class="row"><div class="bd"><div class="s">Ask anything about your courses.</div></div></div>`}</div>
      <div style="display:flex;gap:8px;margin-top:12px"><label class="search" style="flex:1"><input id="aiq" placeholder="Type a question…" aria-label="Question"></label><button class="act" data-act="aisend" ${S.aiBusy ? 'disabled' : ''}>${S.aiBusy ? '…' : 'Send'}</button></div>`;
    return h + `<div class="wrap"><section class="sec">${body}</section></div>`;
  },
  contacts() {
    if (!S.contacts && !S.cLoading) { S.cLoading = 1; loadContacts().then(() => { S.cLoading = 0; render(); }); }
    const cs = contacts(); const d = D(); const profs = cs.filter(c => !c.office);
    const row = (c, i) => `<div class="row in" style="animation-delay:${i * 30}ms">${avatar(c.name, c.office ? '#4C8DFF' : d.C.color(c.course))}<div class="bd"><div class="t">${esc(c.name)}</div><div class="s">${esc([c.role || c.course, c.email || (c.office ? '' : 'no email yet')].filter(Boolean).join(' · '))}</div></div>${c.manual ? `<button class="mailbtn" data-cdel="${esc(c.id)}" aria-label="Delete">✕</button>` : ''}<button class="act" data-cct="${esc(c.id)}">${I.mail}Email</button></div>`;
    return subHero('Contacts', 'Professors from your courses, your saved contacts and university offices', 'icon_portal_256.svg') + `<div class="wrap"><section class="sec"><button class="btn full" data-act="addcontact">+ Add contact</button></section>
      <section class="sec">${secH('Professors', profs.length)}${profs.length ? `<div class="glass rows">${profs.map(row).join('')}</div>` : `<div class="glass caught"><span class="em">👩‍🏫</span><div><b>No professors yet</b><p>They appear after your portal sync, or add one above.</p></div></div>`}</section>
      <section class="sec">${secH('University offices', OFFICES.length)}<div class="glass rows">${OFFICES.map(row).join('')}</div><p class="muted" style="font-size:12px;margin:8px 4px 0">Office emails aren't listed publicly in your data yet. Tap Email to write a draft and add the address, or save it as a contact.</p></section>
      <section class="sec"><button class="btn ghost full" data-cct="__blank" onclick="">Write a new email</button></section></div>`;
  },
  compose() {
    const m = S.mail || (S.mail = { to: '', subject: '', body: '', tpl: null, lang: 'en', course: '', prof: '' });
    const chip = (attr, v, l, on) => `<button class="tchip ${on ? 'on' : ''}" ${attr}="${v}">${l}</button>`;
    return subHero('Compose', m.prof ? 'To ' + esc(m.prof) + (m.course ? ' · ' + esc(m.course) : '') : 'Write an email', 'icon_news_256.svg') + `<div class="wrap"><section class="sec"><div class="tchips">${Object.entries(TPL).map(([k, t]) => chip('data-tpl', k, t.label[m.lang === 'ko' ? 1 : 0], m.tpl === k)).join('')}</div>
      <div class="tchips" style="margin-top:8px">${chip('data-lang', 'en', 'English', m.lang === 'en')}${chip('data-lang', 'ko', 'Korean', m.lang === 'ko')}</div></section>
      <section class="sec gap12"><label class="fld"><span>To</span><input data-mf="to" type="email" inputmode="email" placeholder="professor@ks.ac.kr" value="${esc(m.to)}"></label>
      <label class="fld"><span>Subject</span><input data-mf="subject" placeholder="Subject" value="${esc(m.subject)}"></label>
      <label class="fld"><span>Body</span><textarea data-mf="body" rows="11" placeholder="Write your message…">${esc(m.body)}</textarea></label>
      <button class="btn full" data-mailact="send">${I.mail.replace('<svg', '<svg width="18" height="18" fill="none" stroke="#fff" stroke-width="2"')}Open in my mail app</button>
      <div style="display:flex;gap:8px"><button class="btn ghost" style="flex:1" data-mailact="copy">Copy</button><button class="btn ghost" style="flex:1" data-mailact="share">Share to Telegram</button></div>
      <p class="muted" style="font-size:12px;line-height:16px;text-align:center">Nothing is sent automatically. Your mail app opens with everything filled in, and you press Send.</p></section></div>`;
  },
};

// ---------- assignments ----------
const DOCS = /\.(pdf|docx?|hwp|pptx?|xlsx?|png|jpe?g|gif|webp|heic|zip|txt)$/i, MAXF = 100 * 1024 * 1024;
const fsize = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
function asgs() {
  const d = D();
  return priv().filter(i => i.type === 'assignment').map(it => { const sub = L.submitted(it); const l = it.due ? L.left(it.due) : null; const over = !sub && !!l && l.ms < 0; const cc = d.C.find(it.course || ''); return { it, key: it.tab + '::' + it.id, sub, l, over, todo: !sub && !over, color: d.C.color(it.course || ''), ck: cc ? cc.k : L.norm(it.course || '') }; })
    .sort((a, b) => (a.l ? +a.l.d : 9e15) - (b.l ? +b.l.d : 9e15));
}
const findAsg = k => asgs().find(a => a.key === k) || null;
const stateOf = a => a.sub ? ['ok', 'Submitted'] : a.over ? ['over', 'Overdue'] : a.l ? [a.l.level, a.l.txt + ' left'] : ['cool', 'No due date'];
function asgRow(a, i) {
  const [lv, tx] = stateOf(a);
  return `<button class="row in" style="animation-delay:${Math.min(i, 10) * 35}ms" data-asg="${esc(a.key)}"><span class="stripe" style="background:${a.color};color:${a.color}"></span><div class="bd"><div class="t">${esc(a.it.title)}</div><div class="s">${esc(a.it.course || 'E-class')}${a.l ? ' · ' + esc(fmtDue(a.l.d)) : ''}</div></div><span class="badge ${lv}">${a.sub ? I.check.replace('<svg', '<svg class="bi14"') : ''}${esc(tx)}</span></button>`;
}
const backHero = (t, sub, art, to, label) => hero({ kick: `<button class="link back" data-back="${to}">‹ ${label}</button>`, title: t, sub, art });
function asgBody(it) { // translated description with "Show original" toggle
  const ko = it.ko || {}; const orig = S.asgOrig && (ko.desc || ko.title);
  const title = orig && ko.title ? ko.title : it.title, desc = orig && ko.desc ? ko.desc : it.desc;
  return { title, desc, ko: !!orig, toggle: ko.desc || ko.title ? `<button class="act" data-act="asgorig">${orig ? 'Show translation' : 'Show original'}</button>` : '' };
}
Object.assign(SUBS_EXTRA, {
  invite() {
    if (!S.invite && !S.inviteLoading) { S.inviteLoading = 1; loadInvite(true).then(() => { S.inviteLoading = 0; if (S.sub === 'invite') render(); }); }
    const v = invData() || {};
    const n = v.joined || 0, sn = v.signedIn || 0;
    const head = pageHead({ title: 'Invite friends', sub: 'Grow Korean Universities — starting at Kyungsung', back: true, refresh: false });
    const nextTxt = v.next ? `${v.next.left} more ${v.next.left === 1 ? 'friend' : 'friends'} to <b>${esc(v.next.label)}</b>` : 'Every milestone unlocked. Thank you!';
    const progress = v.next ? Math.round(100 * (n - (v.earned && v.earned.length ? v.earned[v.earned.length - 1].at : 0)) / Math.max(1, v.next.at - (v.earned && v.earned.length ? v.earned[v.earned.length - 1].at : 0))) : 100;
    return head + `<div class="stack">
      <section class="invite-hero-card">
        <span class="blob b1"></span><span class="blob b2"></span>
        <div class="ih-kicker">Invite classmates</div>
        <h2>Kyungsung, in English.<br><span>함께 쓰면 더 편해요.</span></h2>
        <p>Share your link. When a friend opens the bot and signs in, it counts here. Only the count is shown — never their name or data.</p>
        <div class="ih-stats">
          <div><b>${n}</b><span>${n === 1 ? 'friend joined' : 'friends joined'}</span></div>
          <div><b>${sn}</b><span>signed in</span></div>
          <div><b>${esc(v.badge || '—')}</b><span>your badge</span></div>
        </div>
      </section>
      <div class="card invite-actions">
        <button class="btn full big" data-act="inviteshare">${ICO.share}Share on Telegram</button>
        <div class="ia-row">
          <button class="btn ghost" data-act="invitecopy">${ICO.copy}Copy link</button>
          <button class="btn ghost" data-act="inviteqr">${ICO.qr}QR code</button>
        </div>
        <button class="btn ghost full" data-act="invitecopytext">${ICO.copy}Copy message for KakaoTalk</button>
        <div class="link-pill" title="${esc(v.link || '')}"><span>${esc(prettyInvite(v) || v.link || 'Loading your link…')}</span></div>
      </div>
      <div class="card">
        <div class="card-h"><span class="title">Milestones</span><span class="sm">${nextTxt}</span></div>
        <div class="mbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0, Math.min(100, progress))}"><i style="width:${Math.max(4, Math.min(100, progress))}%"></i></div>
        ${ladderHtml(v)}
        <p class="note" style="margin-top:12px">Badges are just for fun — no money or prizes. Unofficial student app.</p>
      </div>
      <div class="card inv-preview">
        <div class="card-h"><span class="title">What friends see</span></div>
        <pre>${esc(v.shareText || '')}</pre>
      </div>
    </div>`;
  },

  assignments() {
    const A0 = asgs(); const A = S.asgCourse ? A0.filter(a => a.ck === S.asgCourse) : A0;
    const cName = S.asgCourse && (D().C.list.find(c => c.k === S.asgCourse) || {}).name;
    const n = { all: A.length, sub: A.filter(a => a.sub).length, todo: A.filter(a => a.todo).length, over: A.filter(a => a.over).length };
    const f = S.seg.asg || 'todo'; const pick = { todo: a => a.todo, sub: a => a.sub, over: a => a.over, all: () => true }[f] || (() => true);
    let list = A.filter(pick); if (S.asgDesc) list = list.slice().reverse();
    const h = backHero('Assignments', cName ? esc(cName) : `${n.all} across ${new Set(A.map(a => a.ck)).size} courses`, 'icon_eclass_256.svg', S.asgFrom || 'more', S.asgFrom === 'home' ? 'Home' : 'More');
    if (S.loading && !S.data) return h + `<div class="wrap sec">${skel(4)}</div>`;
    const bar = (v, c) => `<div class="meter" style="--c:${c}"><i style="width:${n.all ? v / n.all * 100 : 0}%"></i></div>`;
    const summary = `<div class="glass asum in">${ring(n.all ? n.sub / n.all * 100 : null, 88, 9, 'var(--mint)', `<div style="text-align:center"><div class="rbig" style="font-size:22px;line-height:26px">${n.all ? Math.round(n.sub / n.all * 100) : 0}<small>%</small></div><div class="rlab">DONE</div></div>`)}
      <div class="ak"><div><span>Total</span><b>${n.all}</b>${bar(n.all, 'var(--blue)')}</div><div><span>Submitted</span><b>${n.sub}</b>${bar(n.sub, 'var(--mint)')}</div><div><span>Left</span><b>${n.todo}</b>${bar(n.todo, 'var(--amber)')}</div><div><span>Overdue</span><b class="${n.over ? 'bad' : ''}">${n.over}</b>${bar(n.over, 'var(--red)')}</div></div></div>`;
    const filt = seg('asg', [['todo', `To do <em>${n.todo}</em>`], ['sub', `Submitted <em>${n.sub}</em>`], ['over', `Overdue <em>${n.over}</em>`], ['all', `All <em>${n.all}</em>`]], 'g4');
    const tools = `<div class="toolbar2">${cName ? `<button class="mini on" data-asgc="">${esc(shortCourse(cName))} ✕</button>` : '<span class="muted sm">All courses</span>'}<button class="act ghosty" data-act="asgsort" aria-label="Sort by due date">${I.clock}Due ${S.asgDesc ? 'latest first' : 'soonest first'}</button></div>`;
    const empty = { todo: ['🎉', 'Nothing left to do', 'Every assignment here is submitted or past due.'], sub: ['📭', 'Nothing submitted yet', 'Submitted work shows up here after a sync.'], over: ['✨', 'No overdue work', 'Nice, you are on top of everything.'], all: ['📚', 'No assignments yet', 'They appear after your e-class sync.'] }[f];
    return h + `<div class="wrap"><section class="sec">${A0.length ? summary : ''}</section><section class="sec">${filt}${tools}</section><section class="sec" style="margin-top:12px">${list.length ? `<div class="glass rows">${list.map(asgRow).join('')}</div>` : `<div class="glass caught" ${f === 'todo' && n.all ? 'data-confetti="1"' : ''}><span class="em">${empty[0]}</span><div><b>${empty[1]}</b><p>${empty[2]}</p></div></div>`}</section></div>`;
  },
  assignment() {
    const a = findAsg(S.asgId); if (!a) return backHero('Assignment', 'Not found', 'icon_eclass_256.svg', 'assignments', 'Assignments') + `<div class="wrap sec">${emptyBox('Assignment not found', 'It may have been removed in e-class. Pull to refresh.')}</div>`;
    const it = a.it; const [lv, tx] = stateOf(a); const b = asgBody(it); const l = a.l;
    const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '';
    const cd = a.sub ? `<div class="cdown one"><div class="st okc">${I.check.replace('<svg', '<svg class="bi24"')}<b>Submitted</b><small>${esc(it.submittedAt || it.status || '')}</small></div></div>`
      : !l ? '' : l.ms < 0 ? `<div class="cdown one"><div class="st overc"><b>Overdue</b><small>Due ${esc(fmtDue(l.d))} · ${esc(L.left(it.due) && ago(l.d.toISOString()))}</small></div></div>`
      : `<div class="cdown" id="acd">${(l.ms < 864e5 ? [[Math.floor(l.ms / 36e5), 'hours'], [Math.floor(l.ms % 36e5 / 6e4), 'min'], [Math.floor(l.ms % 6e4 / 1e3), 'sec']] : [[Math.floor(l.ms / 864e5), 'days'], [Math.floor(l.ms % 864e5 / 36e5), 'hours'], [Math.floor(l.ms % 36e5 / 6e4), 'min']]).map(([v, u]) => `<div class="st ${l.level}c"><b>${v}</b><small>${u}</small></div>`).join('')}</div>`;
    const pts = it.points || it.pointsPossible || it.points_possible;
    const h = hero({ kick: `<button class="link back" data-back="assignments">‹ Assignments</button>`, title: `<span class="ah ${b.ko ? 'ko' : ''}" lang="${b.ko ? 'ko' : 'en'}">${esc(b.title)}</span>`, sub: `<span class="cdot" style="background:${a.color}"></span>${esc(it.course || 'E-class')}`, art: 'icon_eclass_256.svg' });
    return h + `<div class="wrap"><section class="sec"><div class="stpill ${lv}">${esc(tx)}</div>${cd}</section>
      <section class="sec"><div class="glass pad in">${kv('Due', l ? esc(fmtDue(l.d)) + ' KST' : '<span class="na">No due date</span>')}${kv('Points', pts ? esc(pts) : it.score ? esc(it.score) : '<span class="na">Not listed</span>')}${kv('Status', `<span class="badge ${lv}">${esc(a.sub ? 'Submitted' : a.over ? 'Not submitted · overdue' : 'Not submitted')}</span>`)}${kv('Course', esc(it.course || '—'))}</div></section>
      <section class="sec">${secH('Description', null)}<div class="glass pad in">${b.desc ? `<div class="desc ${b.ko ? 'ko' : ''}" lang="${b.ko ? 'ko' : 'en'}" style="margin:0">${esc(b.desc)}</div>` : '<p class="muted">No description in e-class.</p>'}${b.toggle ? `<div style="margin-top:12px">${b.toggle}</div>` : ''}</div></section>
      <section class="sec"><div class="btnrow">${a.sub ? '' : `<button class="btn" data-sub="submit">${I.clip}Submit</button>`}${it.url ? `<button class="btn ghost" data-open="${esc(it.url)}">${I.ext}Open in e-class</button>` : ''}<button class="btn ghost" data-mail="${esc(it.course || '')}">${I.mail}Ask</button></div></section></div>`;
  },
  submit() {
    const a = findAsg(S.asgId); if (!a) { S.sub = 'assignments'; return SUBS_EXTRA.assignments(); }
    const it = a.it; const m = S.sm || (S.sm = { step: 'form', files: [], text: '', comment: '' });
    const h = hero({ kick: `<button class="link back" data-back="assignment">‹ Assignment</button>`, title: m.step === 'confirm' ? 'Check & confirm' : m.step === 'done' ? 'Submitted' : m.step === 'handoff' ? 'Finish in e-class' : m.step === 'error' ? 'Not submitted' : 'Submit', sub: `${esc(it.course || 'E-class')} · ${esc(it.title)}`, art: 'icon_eclass_256.svg' });
    const where = `<b>${esc(it.course || 'E-class')}</b> – <b>${esc(it.title)}</b>`;
    const filesHtml = m.files.length ? `<div class="glass rows">${m.files.map((f, i) => `<div class="row"><div class="ic fi">${I.doc}</div><div class="bd"><div class="t">${esc(f.name)}</div><div class="s">${fsize(f.size)} · ${esc((f.name.split('.').pop() || '').toUpperCase())}${f.size > MAXF ? ' · too large' : ''}</div></div>${m.step === 'form' ? `<button class="mailbtn" data-sfdel="${i}" aria-label="Remove ${esc(f.name)}">✕</button>` : ''}</div>`).join('')}</div>` : '';
    if (m.step === 'done') return h + `<div class="wrap"><section class="sec"><div class="glass caught" data-confetti="1"><span class="em">🎉</span><div><b>Submitted</b><p>E-class accepted your submission for ${where}.</p></div></div></section><section class="sec"><button class="btn full" data-back="assignment">Back to assignment</button></section></div>`;
    if (m.step === 'handoff') return h + `<div class="wrap"><section class="sec"><div class="glass pad in handoff"><span class="em">🧭</span><b>Upload from the app isn't connected yet</b><p>Nothing was sent. E-class opened so you can attach ${m.files.length ? 'your file' + (m.files.length > 1 ? 's' : '') : 'your work'} and press submit there yourself.</p></div></section>${filesHtml ? `<section class="sec">${secH('Your files', m.files.length)}${filesHtml}</section>` : ''}<section class="sec"><div class="btnrow">${it.url ? `<button class="btn" data-open="${esc(it.url)}">${I.ext}Open in e-class again</button>` : ''}${m.text ? '<button class="btn ghost" data-act="copysubtext">Copy my text</button>' : ''}</div></section></div>`;
    if (m.step === 'error') return h + `<div class="wrap"><section class="sec"><div class="banner err in">${I.warn.replace('<svg', '<svg class="bi"')}<div class="bt"><b>Nothing was submitted</b><span class="clamp2">${esc(m.err || 'Unknown error')}</span></div></div></section><section class="sec"><div class="btnrow"><button class="btn" data-act="subretry">Try again</button>${it.url ? `<button class="btn ghost" data-open="${esc(it.url)}">${I.ext}Open in e-class</button>` : ''}</div></section></div>`;
    if (m.step === 'confirm') return h + `<div class="wrap"><section class="sec"><div class="glass pad in confirm"><div class="k">You are about to submit to</div><div class="where">${where}</div>${a.l ? `<div class="s">${a.over ? 'Overdue · was due ' : 'Due '}${esc(fmtDue(a.l.d))} KST</div>` : ''}</div></section>
      <section class="sec">${secH('Files', m.files.length)}${filesHtml || '<p class="muted">No files attached.</p>'}</section>
      ${m.text ? `<section class="sec">${secH('Text entry', null)}<div class="glass pad desc" style="margin:0">${esc(m.text)}</div></section>` : ''}${m.comment ? `<section class="sec">${secH('Comment', null)}<div class="glass pad desc" style="margin:0">${esc(m.comment)}</div></section>` : ''}
      <section class="sec"><p class="note">Direct upload isn't connected yet, so this opens the assignment in e-class. Nothing is sent from the app.</p><div class="btnrow"><button class="btn ghost" data-act="subedit">Edit</button><button class="btn" data-act="subgo" ${S.subBusy ? 'disabled' : ''}>${I.ext}Opens in e-class</button></div></section></div>`;
    return h + `<div class="wrap"><section class="sec"><label class="drop in" for="sfile"><span class="ti">${I.clip}</span><b>Add files</b><small>PDF, DOCX or images · up to 100 MB each</small><input id="sfile" type="file" multiple accept=".pdf,.doc,.docx,.hwp,.ppt,.pptx,.xlsx,.zip,.txt,image/*"></label></section>
      ${filesHtml ? `<section class="sec">${secH('Attached', m.files.length)}${filesHtml}</section>` : ''}
      <section class="sec"><div class="fld"><label for="stext">Text entry <span class="opt">optional</span></label><textarea id="stext" data-sm="text" rows="5" placeholder="Type or paste your answer">${esc(m.text)}</textarea></div>
      <div class="fld"><label for="scom">Comment to professor <span class="opt">optional</span></label><textarea id="scom" data-sm="comment" rows="2" placeholder="e.g. Sorry for the late upload">${esc(m.comment)}</textarea></div></section>
      <section class="sec"><button class="btn full" data-act="subreview" ${m.files.length || m.text.trim() ? '' : 'disabled'}>Review submission</button><p class="note" style="margin-top:12px">You'll see a confirmation before anything happens.</p></section></div>`;
  },
});
async function subGo() {
  const a = findAsg(S.asgId); if (!a || S.subBusy) return; const m = S.sm; S.subBusy = 1; render();
  try {
    // Metadata only; the stub never uploads. When Canvas upload is wired, files will be sent from here after this same confirmation.
    const r = await api('/private/eclass-submit', { assignmentId: a.it.id, course: a.it.course, url: a.it.url || '', files: m.files.map(f => ({ name: f.name, size: f.size, type: f.type })), text: !!m.text, comment: !!m.comment, dryRun: true });
    if (r && r.ok && r.submitted) { m.step = 'done'; hap('ok'); } else throw Object.assign(new Error(r && r.error || 'not_ready'), { status: 501 });
  } catch (e) {
    if (e.message === 'not_ready') { m.step = 'handoff'; hap('warning'); if (a.it.url) { if (tg && tg.openLink) tg.openLink(a.it.url); else if (!Q.has('shot')) open(a.it.url, '_blank', 'noopener'); } }
    else { m.step = 'error'; m.err = e.message; hap('error'); }
  } finally { S.subBusy = 0; render(); }
}

// ---------- sheets ----------
let sheetReturn = null;
const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';
function openSheet(html) {
  if (!sheetReturn) sheetReturn = document.activeElement;
  const body = $('#sheetBody'); body.innerHTML = html;
  const h = body.querySelector('h3'); if (h && !h.id) h.id = 'sheetTitle';
  $('#sheet').setAttribute('aria-labelledby', h ? h.id : 'sheetTitle');
  $('#sheet').classList.add('open'); $('#sheetBg').classList.add('open');
  animateRings($('#sheet')); hap('light'); if (tg && tg.BackButton) tg.BackButton.show();
  // move focus into the sheet so keyboard and screen-reader users land inside the dialog
  requestAnimationFrame(() => { const first = body.querySelector(FOCUSABLE); try { (first || $('#sheet')).focus({ preventScroll: true }); } catch { } });
}
const closeSheet = () => {
  const wasOpen = $('#sheet').classList.contains('open');
  $('#sheet').classList.remove('open'); $('#sheetBg').classList.remove('open');
  clearInterval(openSheet.t); updateBack();
  // ...and return it to whatever opened the sheet
  if (wasOpen) { const back = sheetReturn; sheetReturn = null; if (back && typeof back.focus === 'function' && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch { } } }
};
function findItem(key) { const [tab, id] = key.split('::'); return (all()[tab] || []).find(i => i.id === id); }
function itemSheet(it) {
  const l = it.due ? L.left(it.due) : null; const col = it.course ? D().C.color(it.course) : '#7B3FE4';
  const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  const cd = l => l.ms < 0 ? `<div style="grid-column:span 3"><b style="color:var(--red)">Overdue</b><small>${esc(l.txt)}</small></div>` : (() => { const a = l.ms; return `<div><b>${Math.floor(a / 864e5)}</b><small>days</small></div><div><b>${Math.floor(a % 864e5 / 36e5)}</b><small>hours</small></div><div><b>${Math.floor(a % 36e5 / 6e4)}</b><small>min</small></div>`; })();
  openSheet(`<div class="sh-hero" style="--c:${col}"><div class="k">${esc(LABEL[it.tab])}${it.type && it.type !== 'notice' ? ' · ' + esc(it.type) : ''}</div><h3>${esc(it.title)}</h3>${it.course || it.label ? `<p>${esc(it.course || it.label)}</p>` : ''}</div>
    ${l ? `<div class="cdown" id="cd">${cd(l)}</div>` : ''}<div class="kvs">${kv('Due', l ? fmtDue(l.d) : '')}${kv('Score', it.score)}${kv('Status', it.status)}${kv('Date', it.date)}${kv('Professor', it.professor)}${kv('Credits', it.credits)}</div>
    ${it.desc ? `<div class="desc">${esc(it.desc)}</div>` : ''}${it.ko ? `<details class="desc" style="margin-top:12px"><summary>Show original (Korean)</summary>${Object.values(it.ko).map(v => `<div lang="ko" class="ko">${esc(v)}</div>`).join('')}</details>` : ''}${it.url ? `<button class="btn full" style="margin-top:20px" data-open="${esc(it.url)}">Open original ↗</button>` : ''}`);
  if (l && l.ms > 0) openSheet.t = setInterval(() => { const n = L.left(it.due), e = $('#cd'); if (e && n) e.innerHTML = cd(n); }, 30000);
}
function statTiles(r, col) {
  const a = r.attCnt; const sc = r.total ? esc(r.total.label) : r.pct != null ? Math.round(r.pct) : null;
  const t2 = sc != null ? `<div class="st"><b style="color:${col}">${sc}</b><small>${r.total ? 'Grade' : 'Average'}</small></div>`
    : a ? `<div class="st"><b class="${a.absent >= 3 ? 'bad' : ''}">${a.absent}</b><small>Absences${a.late ? ' · ' + a.late + ' late' : ''}</small></div>`
    : `<div class="st"><span class="ng">Not graded</span><small>Score</small></div>`;
  return `<div class="cdown">
    <div class="st">${ring(r.attPct, 44, 5, col, r.attPct == null ? null : Math.round(r.attPct) + '<small>%</small>')}<small>Attendance</small></div>
    ${t2}<div class="st"><b>${r.done}<span class="of">/${r.asg.length}</span></b><small>Submitted</small></div></div>`;
}
function classSheet(id) {
  const d = D(); const c = d.tt.find(x => x.id === id); if (!c) return;
  const col = d.C.color(c.name); const r = d.perf.rows.find(x => d.C.find(c.name) && x.key === d.C.find(c.name).k);
  const sessions = d.tt.filter(x => L.norm(x.name) === L.norm(c.name)).map(x => DNAME[x.dk] + ' ' + fmtMin(x.s)).join(', ');
  const nextDl = d.dl.find(x => x.l.ms > 0 && d.C.find(x.course) === d.C.find(c.name));
  const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  openSheet(`<div class="sh-hero" style="--c:${col}"><div class="k">${DNAME[c.dk]} · ${fmtMin(c.s)}–${fmtMin(c.e)}</div><h3>${esc(c.name)}</h3><p>${esc(roomText(c.room))}</p></div>
  ${r ? statTiles(r, col) : ''}
  <div class="kvs">${kv('Professor', c.professor)}${kv('Credits', c.credits)}${kv('Sessions', sessions)}${kv('Next deadline', nextDl ? nextDl.title + ' · ' + nextDl.l.txt : '')}</div>
  <div class="btnrow"><button class="btn" data-mail="${esc(c.name)}">${I.mail}Email</button><button class="btn ghost" data-asgc="${esc(r ? r.key : L.norm(c.name))}">${I.doc}Assignments</button>${r ? `<button class="btn ghost" data-course="${esc(r.key)}">Performance</button>` : ''}</div>`);
}
function courseSheet(key) {
  const r = D().perf.rows.find(x => x.key === key); if (!r) return;
  openSheet(`<div class="sh-hero" style="--c:${r.color}"><div class="k">Course performance</div><h3>${esc(r.name)}</h3><p>${esc([r.professor, r.credits && r.credits + ' credits'].filter(Boolean).join(' · '))}</p></div>
  ${statTiles(r, r.color)}
  ${r.risk.length ? `<div class="flags" style="margin-top:12px">${r.risk.map(x => `<span class="flag r">⚠ ${esc(x)}</span>`).join('')}</div>` : ''}
  <button class="btn full" style="margin-top:16px" data-mail="${esc(r.name)}">Email professor</button><div class="sec-h" style="margin-top:20px"><h2>Scores</h2></div>${r.grades.length ? `<div class="glass rows">${r.grades.map(g => `<div class="row"><div class="bd"><div class="t">${esc(g.title)}</div>${g.sc && g.sc.pct != null ? `<div class="meter" style="--c:${r.color}"><i style="width:${g.sc.pct}%"></i></div>` : ''}</div><div class="grade" style="font-size:17px">${esc(g.score)}</div></div>`).join('')}</div>` : '<p class="muted">No item scores yet.</p>'}
  <div class="sec-h" style="margin-top:20px"><h2>Assignments</h2></div>${r.asg.length ? `<div class="glass rows">${r.asg.map(a => `<div class="row"><div class="bd"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.due || '')}</div></div><span class="badge ${a.sub ? 'ok' : a.missing ? 'over' : 'warm'}">${a.sub ? 'Submitted' : a.missing ? 'Missing' : 'Open'}</span></div>`).join('')}</div>` : '<p class="muted">No assignments yet.</p>'}`);
}
function syncSheet() {
  const s = syncState(); const busy = ['requested', 'running'].includes(s.ps.status);
  openSheet(`<div class="sh-hero"><div class="k">Portal & e-class</div><h3>${esc(s.txt)}</h3><p>Last synced ${esc(ago(s.ps.lastSynced))}${s.ps.message ? ' · ' + esc(s.ps.message) : ''}</p></div>
  <button class="btn full" style="margin-top:20px" data-act="sync" ${busy ? 'disabled' : ''}>${busy ? 'Sync requested' : 'Sync now'}</button>`);
}

// ---------- confetti ----------
function confetti() {
  if (S.celebrated || matchMedia('(prefers-reduced-motion: reduce)').matches) return; S.celebrated = true; hap('ok');
  const cv = $('#confetti'), x = cv.getContext('2d'); const W = cv.width = innerWidth * devicePixelRatio, H = cv.height = innerHeight * devicePixelRatio;
  const cols = ['#3DF5C4', '#4C8DFF', '#FF5FA2', '#7B3FE4', '#FFB547'];
  const ps = Array.from({ length: 120 }, () => ({ x: W / 2, y: H * .35, vx: (Math.random() - .5) * 26, vy: -Math.random() * 26 - 6, s: (Math.random() * 6 + 4) * devicePixelRatio, c: cols[Math.random() * 5 | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .4 }));
  let f = 0; (function tick() { x.clearRect(0, 0, W, H); ps.forEach(p => { p.vy += .7; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }); if (++f < 140) requestAnimationFrame(tick); else x.clearRect(0, 0, W, H); })();
}

// ---------- render ----------
function animateRings(root) { requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('.pr[data-off]').forEach(c => c.style.strokeDashoffset = c.dataset.off))); }
function moveNavPill() { const b = $('#nav button.on'), p = $('#navPill'); if (!b) return; p.style.width = b.offsetWidth + 'px'; p.style.transform = `translateX(${b.offsetLeft}px)`; }
function updateBack() { if (!tg || !tg.BackButton) return; (S.view === 'home' && !S.sub) ? tg.BackButton.hide() : tg.BackButton.show(); }
let lastView = null;
function render() {
  const focus = document.activeElement && document.activeElement.id === 'q' ? document.activeElement.selectionStart : null;
  const key = S.view + '/' + (S.sub || '');
  const vfn = VIEWS[S.view] || (SUBS && SUBS[S.view]);
  view.innerHTML = vfn();
  if (key !== lastView) { view.style.animation = 'none'; void view.offsetWidth; view.style.animation = ''; lastView = key; }
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  moveNavPill(); animateRings(view);
  const nb = $('#navBadge'); const n = S.data ? notices().filter(isNew).length : 0; nb.textContent = n > 99 ? '99+' : n; nb.classList.toggle('show', n > 0 && S.view !== 'updates');
  if (focus != null) { const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(focus, focus); } }
  if (S.data && view.querySelector('[data-confetti]')) setTimeout(confetti, 350);
  updateBack();
}
function go(v, sub = null) { if (S.view === v && S.sub === sub) return; hap('sel'); S.view = v; S.sub = sub; S.q = ''; render(); scrollTo({ top: 0, behavior: 'smooth' }); }

// ---------- data ----------
// e-class loads in small server steps (free plan request limits): keep calling continue until done
let contRun = false;
async function runContinue() { if (contRun) return; contRun = true; let r = {};
  try { for (let i = 0; i < 15; i++) { r = await api('/api/sync/continue', {}); if (r.privateSync && S.data) { S.data.state.privateSync = r.privateSync; render(); } if (!r.continue) break; if (r.busy) await new Promise(x => setTimeout(x, 2500)); }
    if (r.done) { toast('E-class synced'); hap('ok'); } else if (r.again) { toast('Code accepted. Enter the next code'); } else if (r.ok === false) { toast((r.privateSync && r.privateSync.message) || 'E-class sync stopped'); hap('error'); }
  } catch { toast('E-class is still loading — reopen the app to continue'); } finally { contRun = false; } await load(); }
async function load(trigger) {
  S.loading = true; render();
  try {
    if (trigger) {
      api('/api/check', { force: trigger === 'force' }).then(r => { if (r && !r.throttled && r.added) setTimeout(() => load(false), 6000); }).catch(() => {});
    }
    const d = await api('/api/feed'); d._v = Date.now(); maybeSwitchStudent(d.me && d.me.studentId); S.data = d; if (d.invite) S.invite = { ...S.invite, ...d.invite }; S.err = DEMO && Q.has('fail') ? 'network timeout (fetch /api/feed took longer than 10 s)' : null;
    const ps = d.state.privateSync || {}; const stale = !ps.lastSynced || Date.now() - new Date(ps.lastSynced) > 30 * 6e4;
    if (ps.status === 'eclass_loading' && !contRun) setTimeout(runContinue, 300);
    if (trigger && stale && !['requested', 'running', 'eclass_loading'].includes(ps.status)) api('/api/sync', {}).then(r => { if (r && r.privateSync) { S.data.state.privateSync = r.privateSync; render(); } }).catch(() => {});
    if (trigger === 'force') hap('ok');
  } catch (e) {
    if (e.status === 403) { gate(e.why); return; }
    if (e.status === 401) return;
    S.err = e.message; hap('error');
  } finally { S.loading = false; }
  if ($('#nav').style.display !== 'none') render();
  const op = Q.get('open'); if (op && S.data && !S.opened) { S.opened = 1; const [k, v] = op.split(':'); if (k === 'cls') classSheet(v === 'next' && D().next ? D().next.id : (v || (D().tt[0] || {}).id)); if (k === 'invite-qr') qrSheet(); if (k === 'course') courseSheet(v || (D().perf.rows.find(r => r.asg.length) || {}).key);    if (k === 'mail') compose({ course: (D().tt[0] || {}).name }); if (k === 'privacy') openSheet(PRIVACY_HTML); if (k === 'delete') deleteSheet();
    if (k === 'item') { const it = notices()[0]; if (it) itemSheet(it); } if (k === 'refresh') showRefreshPreset(v || Q.get('rs') || 'busy'); }
  if (Q.get('asg') && S.data && !S.asgId) { const A = asgs(); const a = A.find(x => x.todo && x.it.desc) || A.find(x => x.todo) || A[0]; if (a) { S.asgId = a.key; if (Q.get('orig')) S.asgOrig = true; if (['assignment', 'submit'].includes(Q.get('tab'))) S.sub = Q.get('tab');
    if (S.sub === 'submit') { S.sm = { for: a.key, step: Q.get('step') || 'form', files: Q.get('files') ? [{ name: 'Midterm_report_final_v3_AliMuhammad.pdf', size: 2411724, type: 'application/pdf' }, { name: 'IMG_20261103_scan.jpg', size: 846233, type: 'image/jpeg' }] : [], text: Q.get('files') ? 'Answers for questions 1-4 are in the PDF. Question 5 is below.' : '', comment: '' }; } render(); } }
}
// ---------- sign-in, consent, e-class connect, account ----------
const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const CONSENT_V = '2026-11-09';
const UNOFFICIAL = 'Unofficial · starting with Kyungsung University · not affiliated with the university';
const kclock = iso => { const d = Date.parse(iso || ''); return isNaN(d) ? '' : new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }); };
const kday = iso => { const d = Date.parse(iso || ''); return isNaN(d) ? '' : new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }); };

const PRIVACY_HTML = `<div class="sh-hero" style="--c:#7B3FE4"><div class="k">Privacy notice · v${CONSENT_V}</div><h3>What this app does with your data</h3><p>${UNOFFICIAL}</p></div>
  <div class="pn">
    <h4>What is stored</h4><p>Your student ID. Your portal password <b>only when “Stay signed in” is on</b>, and then encrypted with AES-256-GCM. Your e-class session cookies, also encrypted. The timetable, grades, attendance, assignments, announcements, notices and contacts you sync, plus your settings.</p>
    <h4>What is never stored</h4><p>Google Authenticator secrets, TOTP seeds or generated codes. The app only sends the 6-digit code you type once, to finish a sign-in. Passwords and codes are never written to logs.</p>
    <h4>Why</h4><p>To show your own school data in English and send alerts about your own courses and deadlines.</p>
    <h4>Where</h4><p>Cloudflare (Workers and D1) stores the data. Course and notice text may be sent to the translation provider (LG EXAONE or Cloudflare Workers AI) — never your student ID, password or cookies. The app loads the Inter and Noto Sans KR fonts from Google Fonts, so Google receives your IP address when a page opens; the fonts are not used to identify you.</p>
    <h4>Your controls</h4><p>Sign out, forget your saved password, or delete everything from More → Account &amp; privacy, or with <b>/delete</b> in the bot. Deletion removes every row the app keeps for you. A one-way hash (HMAC) of your student ID is kept only to stop password lockout attacks; it contains no personal data.</p>
    <h4>Contact</h4><p>Ali, the student who made this app, through ${botHandle()}.</p>
  </div>`;

// ---- consent ----
function showConsent(note) {
  $('#nav').style.display = 'none'; clearInterval(lockTick.h); clearInterval(startConnectTimer.h); closeSheet();
  if (tg && tg.BackButton) tg.BackButton.hide();
  S.consent = { agree: false, age: false, version: (S.me && S.me.consentVersion) || CONSENT_V };
  const card = (ci, t, p) => `<div class="c-card in"><span class="ci">${ci}</span><b>${t}</b><p>${p}</p></div>`;
  view.innerHTML = `<div class="consent in"><div class="lg-orb a"></div><div class="lg-orb b"></div>
    <div class="c-top"><span class="badge-un">Unofficial student-made app</span><div class="lg-mark"><span>KS</span></div>
      <h1>Your data, your call</h1>
      <p>KS Updates is built by a Kyungsung student. It isn't run or endorsed by Kyungsung University.</p></div>
    <div class="c-cards">
      ${card('🔐', 'What we store', 'Your student ID, your password only if you stay signed in (encrypted), e-class cookies (encrypted) and your synced school data.')}
      ${card('🎯', 'Why', 'To show your own data in English and alert you about your own courses.')}
      ${card('🛡️', 'How it stays safe', 'Encrypted at rest in Cloudflare. Never logged, never sold, never shared with the university.')}
      ${card('✋', 'Your controls', 'Sign out, forget your password, or delete everything at any time.')}
    </div>
    <div class="glass c-agree">
      ${note ? `<div class="lg-note">${esc(note)}</div>` : ''}
      <label class="c-check"><input type="checkbox" id="ckAgree"><span class="box">${I.check}</span><span>I agree to the <button type="button" class="link" data-act="consentnotice">privacy notice</button>.</span></label>
      <label class="c-check"><input type="checkbox" id="ckAge"><span class="box">${I.check}</span><span>I am 14 or older (PIPA).</span></label>
      <button class="btn full" id="ckGo" data-act="consentagree" disabled>Agree &amp; continue</button>
      <p class="c-foot">${UNOFFICIAL}</p>
    </div></div>`;
  scrollTo({ top: 0 });
}
function updateConsentBtn() { const b = $('#ckGo'); if (b) b.disabled = !(S.consent && S.consent.agree && S.consent.age); }
async function acceptConsent() {
  if (!(S.consent && S.consent.agree && S.consent.age)) return;
  const b = $('#ckGo'); if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>Saving…'; }
  try { await api('/api/consent', { accept: true, version: S.consent.version }); if (S.me) S.me.consent = true; hap('ok'); showLogin(); }
  catch (e) { hap('error'); toast('Could not save consent. Try again.'); if (b) { b.disabled = false; b.textContent = 'Agree & continue'; } }
}

// ---- sign-in ----
function showLogin(why, msg) {
  S.login = S.login || { keep: true };
  if (Q.get('lock')) S.login.lockUntil = Date.now() + (+Q.get('lock') || 900) * 1000;
  $('#nav').style.display = 'none'; closeSheet(); if (tg && tg.BackButton) tg.BackButton.hide();
  const note = msg || (why === 'session expired' ? 'Your session ended. Please sign in again.' : why === 'signed out' ? 'You signed out.' : why === 'login_blocked' ? 'Sign-in is paused to protect your Kyungsung account.' : '');
  const keep = S.login.keep !== false;
  view.innerHTML = `<div class="login in"><div class="lg-orb a"></div><div class="lg-orb b"></div>
    <div class="lg-top"><span class="badge-un">Unofficial app</span><div class="lg-mark"><span>KS</span></div>
      <h1>Sign in with your<br><span class="grad">Kyungsung portal</span> account</h1>
      <p>Use your own student ID and portal password. Your data stays yours.</p></div>
    <form class="glass lg-card" id="lgForm" autocomplete="on" novalidate>
      ${note ? `<div class="lg-note">${esc(note)}</div>` : ''}
      <div class="lg-f"><label for="lgId">Student ID</label><div class="lg-in"><input id="lgId" name="username" inputmode="text" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="a20xxxxxxx" value="${esc(S.login.id || '')}" required></div></div>
      <div class="lg-f"><label for="lgPw">Password</label><div class="lg-in"><input id="lgPw" name="password" type="password" autocomplete="current-password" placeholder="Your portal password" required><button type="button" class="lg-eye" data-act="pweye" aria-label="Show password" aria-pressed="false">${EYE}</button></div></div>
      <button type="button" class="lg-switch" data-act="keeptoggle" role="switch" aria-checked="${keep}"><span class="sw ${keep ? 'on' : ''}"></span><span class="lks"><b>Stay signed in</b><small>${keep ? '30 days. Your password is encrypted so sync can run for you.' : '12 hours. Each sync will ask for your password once.'}</small></span></button>
      <div class="lg-steps" id="lgSteps" aria-live="polite">${['Connecting', 'Signing in', 'Loading timetable & grades', 'Done'].map((s, i) => `<div class="lgs" data-step="${i}"><i></i><span>${s}</span></div>`).join('')}</div>
      <div class="lg-err" id="lgErr" role="alert" aria-live="assertive"></div>
      <button class="btn full lg-go" id="lgGo" type="submit">Sign in</button>
      <p class="lg-policy">Kyungsung locks an account after 5 wrong passwords. This app stops after 3: sign-in pauses for 15 minutes after the first wrong try, 1 hour after the second, and stops completely after the third, so guesses can never use up your 5 tries. <button type="button" class="link" data-open="https://portal.ks.ac.kr/user/login.do">Reset on portal.ks.ac.kr ↗</button></p>
    </form>
    <p class="lg-foot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>Your password is sent only to the Kyungsung portal. It is saved, encrypted, only when <b>Stay signed in</b> is on — never shown, logged or kept on this device.</span></p></div>`;
  const f = $('#lgForm'); f.addEventListener('submit', e => { e.preventDefault(); doLogin(); });
  if (S.login.lockUntil > Date.now()) lockTick();
  setTimeout(() => { const i = $(S.login.id ? '#lgPw' : '#lgId'); if (i && !Q.has('shot')) i.focus(); }, 350);
}
function lockTick() {
  clearInterval(lockTick.h); const b = $('#lgGo'), er = $('#lgErr');
  const t = () => {
    const ms = (S.login.lockUntil || 0) - Date.now(); if (!b) return;
    if (ms <= 0) { clearInterval(lockTick.h); b.disabled = false; b.textContent = 'Sign in'; if (er) er.textContent = ''; return; }
    b.disabled = true; b.textContent = `Try again in ${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0')}`;
    if (er) er.textContent = 'Sign-in is paused to protect your Kyungsung account.';
  };
  t(); lockTick.h = setInterval(t, 1000);
}
async function doLogin() {
  const id = ($('#lgId').value || '').trim(), pwEl = $('#lgPw'), pw = pwEl.value, keep = S.login.keep !== false, er = $('#lgErr'), b = $('#lgGo');
  S.login.id = id;
  er.textContent = '';
  if (!id || !pw) { er.textContent = !id ? 'Enter your student ID.' : 'Enter your password.'; hap('error'); $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); return; }
  b.disabled = true; b.innerHTML = '<span class="spin2"></span>Signing in…';
  const steps = [...document.querySelectorAll('#lgSteps .lgs')];
  const setStep = n => steps.forEach((el, i) => { el.classList.toggle('on', i === n); el.classList.toggle('done', i < n); });
  const stepsEl = $('#lgSteps'); if (stepsEl) stepsEl.style.display = 'flex';
  setStep(0); const t1 = setTimeout(() => setStep(1), 450); const t2 = setTimeout(() => setStep(2), 1200);
  try {
    const r = await api('/api/login', { id, password: pw, keep });
    clearTimeout(t1); clearTimeout(t2); setStep(3);
    pwEl.value = '';
    S.data = null; S.acct = null; S.contacts = null;
    Sess.save(r.token, r.exp); hap('ok'); S.login.lockUntil = 0; $('#nav').style.display = '';
    if (r.me && r.me.studentId) rememberSid(r.me.studentId);
    await load(true);
    if (r.invitePrompt) maybeInvitePrompt(true);
    if (r.eclass && r.eclass.connected === false) showConnect();
  } catch (e) {
    clearTimeout(t1); clearTimeout(t2); setStep(-1); if (stepsEl) stepsEl.style.display = 'none';
    pwEl.value = ''; hap('error'); b.disabled = false; b.textContent = 'Sign in';
    const j = e.body || {};
    if (e.status === 428 || j.error === 'consent_required') { showConsent('Please read and accept the privacy notice first.'); return; }
    if (j.hard) {
      er.textContent = j.message || 'Three wrong passwords were tried for this student ID, so sign-in is stopped until it is reset.';
      $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); return;
    }
    if (j.error === 'sid_limit') { er.textContent = j.message || 'Too many different student IDs today. Try again tomorrow.'; return; }
    if (e.status === 429 || j.error === 'locked') { S.login.lockUntil = Date.parse(j.retryAt) || Date.now() + 15 * 6e4; lockTick(); return; }
    if (j.error === 'wrong') {
      S.login.lockUntil = Date.parse(j.retryAt) || 0;
      er.textContent = 'Student ID or password is incorrect.';
      if (S.login.lockUntil > Date.now()) lockTick(); else if (j.attemptsLeft != null) er.textContent += ` ${j.attemptsLeft} attempt${j.attemptsLeft === 1 ? '' : 's'} left.`;
    }
    else if (j.error === 'busy') er.textContent = 'A sign-in is already running. Wait a moment.';
    else if (j.error === 'not_configured') er.textContent = "Sign-in isn't set up on the server yet.";
    else if (j.error === 'portal_unavailable') er.textContent = j.message || 'The portal is not responding. Try again later.';
    else if (e.status === 403) { gate(e.why); return; }
    else er.textContent = "Couldn't reach the server. Check your connection and try again.";
    $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); pwEl.focus();
  }
}
const sessInfo = () => { const m = /^v1\.\d+\.(\d+)\./.exec(Sess.t || ''); return m ? 'Session ends ' + new Date(+m[1]).toLocaleString('en-GB', { timeZone: 'Asia/Seoul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' KST' : 'Signed in on this device'; };
async function signOut() { hap('medium'); try { await api('/api/logout', {}); } catch { } Sess.clear(); clearClientCaches(); showLogin('signed out'); }

// ---- e-class one-time connect ----
const shiftTxt = (iso) => { const ms = Date.parse(iso || '') - Date.now(); if (isNaN(ms) || ms <= 0) return 'expired'; return `${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0')}`; };
function showConnect() {
  const st = Q.get('cstep') || 'start';
  S.connect = { step: st, busy: false, msg: '', error: '', otpExpiresAt: st === 'otp' ? new Date(Date.now() + 590e3).toISOString() : null, left: null };
  connectRender();
}
function connectRender() {
  const C = S.connect || (S.connect = { step: 'start', busy: false, msg: '', error: '' });
  $('#nav').style.display = 'none'; closeSheet(); if (tg && tg.BackButton) tg.BackButton.hide();
  clearInterval(startConnectTimer.h);
  const idx = C.step === 'otp' ? 1 : C.step === 'loading' || C.step === 'done' ? 2 : 0;
  const dots = `<div class="cx-dots">${['Connect', 'Authenticator', 'Code'].map((l, i) => `<div class="cxd ${i === idx ? 'on' : ''} ${i < idx ? 'done' : ''}"><i>${i < idx ? '✓' : i + 1}</i><span>${l}</span></div>`).join('')}</div>`;
  let body = '';
  if (C.step === 'start') body = `<div class="cx-top"><div class="lg-mark"><span>🔗</span></div><h1>Connect e-class once</h1><p>One Authenticator code unlocks your assignments, grades and announcements. The app never sees or stores your Authenticator secret.</p></div>
    ${dots}
    <div class="glass cx-tip in"><b>What happens</b><p>1. The app opens e-class through your portal session.<br>2. Google Authenticator shows a 6-digit code for Kyungsung.<br>3. You type it here once. The session is then kept warm automatically.</p></div>
    <button class="btn full" data-act="connectstart" ${C.busy ? 'disabled' : ''}>${C.busy ? '<span class="spin2"></span>Connecting…' : 'Connect e-class'}</button>
    <button class="btn ghost full" style="margin-top:10px" data-act="connectskip">Skip for now</button>
    <p class="note" style="text-align:center;margin-top:12px">Skip and connect later from More → Connect e-class.</p>`;
  else if (C.step === 'otp') body = `<div class="cx-top"><div class="lg-mark"><span>🔐</span></div><h1>Enter your 6-digit code</h1><p>Open Google Authenticator and type the current code for Kyungsung e-class.</p></div>
    ${dots}
    <div class="cx-otp"><div class="cring"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="28"/><circle class="pr" data-cring cx="32" cy="32" r="28"/></svg><b data-cexp="${esc(C.otpExpiresAt || '')}" data-ctext>${esc(shiftTxt(C.otpExpiresAt))}</b></div>
      <div class="otpwrap">${[0, 1, 2, 3, 4, 5].map(i => `<input class="otpbox" data-otpi="${i}" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" maxlength="1" aria-label="Digit ${i + 1}">`).join('')}</div></div>
    ${C.msg ? `<div class="cx-msg ok">${esc(C.msg)}</div>` : ''}${C.error ? `<div class="cx-msg bad">${esc(C.error)}</div>` : ''}
    <button class="btn full" data-act="connectotp" ${C.busy ? 'disabled' : ''}>${C.busy ? '<span class="spin2"></span>Checking…' : 'Verify code'}</button>
    <button class="btn ghost full" style="margin-top:10px" data-act="connectstart" ${C.busy ? 'disabled' : ''}>Request a new code</button>
    <p class="note" style="text-align:center;margin-top:12px">Codes change every 30 seconds. Three wrong codes stop the request to protect your e-class account.</p>`;
  else if (C.step === 'loading') body = `<div class="cx-top"><div class="lg-mark"><span>📚</span></div><h1>Loading your e-class</h1><p>${esc(C.msg || 'Courses, assignments and announcements…')}</p></div><div class="cx-load"><span class="spin2 big"></span></div><p class="note" style="text-align:center">This happens in small steps, so it can take a moment.</p>`;
  else if (C.step === 'done') body = `<div class="cx-top" data-confetti="1"><div class="lg-mark ok"><span>✓</span></div><h1>E-class connected</h1><p>Assignments, grades and announcements will now appear in the app. The session is refreshed automatically while it lasts.</p></div>
    <button class="btn full" data-act="connectdone">Open my timetable</button><button class="btn ghost full" style="margin-top:10px" data-act="connectskip">Back to app</button>`;
  else body = `<div class="cx-top"><div class="lg-mark bad"><span>!</span></div><h1>E-class paused</h1><p>${esc(C.error || 'Something went wrong.')}</p></div>
    <button class="btn full" data-act="connectstart" ${C.busy ? 'disabled' : ''}>Try again</button><button class="btn ghost full" style="margin-top:10px" data-act="connectskip">Skip for now</button>`;
  view.innerHTML = `<div class="connect in"><div class="lg-orb a"></div><div class="lg-orb b"></div>${body}<p class="c-foot">${UNOFFICIAL}</p></div>`;
  if (C.step === 'otp') { startConnectTimer(); requestAnimationFrame(() => { const f = document.querySelector('[data-otpi="0"]'); if (f && !Q.has('shot')) f.focus(); }); }
  if (C.step === 'done') setTimeout(confetti, 300);
  scrollTo({ top: 0 });
}
function startConnectTimer() {
  clearInterval(startConnectTimer.h);
  const tick = () => {
    const el = document.querySelector('[data-cexp]'); if (!el) return;
    const ms = Date.parse(el.dataset.cexp || '') - Date.now(), total = 590e3;
    const c = document.querySelector('[data-cring]');
    if (c) { const circ = 2 * Math.PI * 28; c.style.strokeDasharray = circ; c.style.strokeDashoffset = circ * (1 - Math.max(0, Math.min(1, ms / total))); }
    const t = document.querySelector('[data-ctext]'); if (t) t.textContent = ms <= 0 ? 'expired' : `${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0')}`;
    if (ms <= 0) clearInterval(startConnectTimer.h);
  };
  tick(); startConnectTimer.h = setInterval(tick, 1000);
}
async function connectStart(password) {
  const C = S.connect || (S.connect = { step: 'start' });
  C.busy = true; C.error = ''; C.msg = ''; if (C.step !== 'otp') C.step = 'start';
  connectRender();
  try { const r = await api('/api/eclass/connect', password ? { password } : {}); applyConnect(r); }
  catch (e) {
    C.busy = false;
    if (e.status === 401) { showLogin(e.why || 'signed out'); return; }
    if (e.status === 403) { gate(e.why); return; }
    C.step = 'error'; C.error = e.message || 'The request failed.'; connectRender();
  }
}
function applyConnect(r) {
  const C = S.connect || (S.connect = {}); C.busy = false;
  if (r.otpExpiresAt) C.otpExpiresAt = r.otpExpiresAt;
  if (r.status === 'needs_password' || r.error === 'needs_password') { C.step = 'start'; connectRender(); askPassword('connect'); return; }
  if (r.throttled) { C.step = 'error'; C.error = `A new code can be requested at ${kclock(r.retryAt) || 'a later time'} KST.`; connectRender(); return; }
  if (r.error === 'locked' || r.error === 'wrong' || r.status === 'login_blocked') { showLogin('login_blocked', r.message || ''); return; }
  if (r.status === 'otp_needed' || r.again) { C.step = 'otp'; C.msg = r.again ? 'Code accepted. E-class asks for one more code.' : ''; C.error = ''; connectRender(); return; }
  if (r.continue || r.status === 'eclass_loading') { C.step = 'loading'; C.msg = 'Loading your e-class courses…'; connectRender(); runConnectContinue(); return; }
  if (r.ok) { C.step = 'done'; connectRender(); return; }
  C.step = 'error'; C.error = r.error || 'E-class did not answer. Try again in a moment.'; connectRender();
}
let connectRun = false;
async function runConnectContinue() {
  if (connectRun) return; connectRun = true; const C = S.connect; C.busy = true;
  try {
    for (let i = 0; i < 15; i++) {
      const r = await api('/api/sync/continue', {});
      const ps = r.privateSync || (S.data && S.data.state.privateSync) || {};
      if (r.busy) { await new Promise(x => setTimeout(x, 2500)); continue; }
      if (r.again) { C.busy = false; C.step = 'otp'; C.msg = 'Code accepted. E-class asks for one more code.'; if (ps.otpExpiresAt) C.otpExpiresAt = ps.otpExpiresAt; connectRender(); return; }
      if (!r.continue) {
        C.busy = false;
        if (r.ok === false) { C.step = 'error'; C.error = ps.message || r.error || 'E-class could not finish signing in.'; } else { C.step = 'done'; }
        connectRender(); break;
      }
      C.msg = ps.message || 'Loading e-class…'; connectRender();
    }
  } catch (e) { C.busy = false; C.step = 'error'; C.error = e.message || 'E-class is still loading. Open the app again to continue.'; connectRender(); }
  finally { connectRun = false; api('/api/feed').then(d => { d._v = Date.now(); S.data = d; }).catch(() => { }); }
}
async function submitConnectOtp() {
  const C = S.connect || (S.connect = {}); const code = [...document.querySelectorAll('[data-otpi]')].map(i => i.value).join('');
  if (!/^\d{6}$/.test(code)) { toast('Enter the 6-digit code'); hap('error'); return; }
  C.busy = true; C.error = ''; C.msg = ''; connectRender();
  try {
    const r = await api('/api/otp', { code });
    C.busy = false;
    if (r.continue) { C.step = 'loading'; C.msg = 'Code accepted. Connecting e-class…'; connectRender(); runConnectContinue(); return; }
    if (r.again) { C.step = 'otp'; C.msg = 'Code accepted. E-class asks for one more code.'; C.error = ''; connectRender(); return; }
    if (r.stopped) { C.step = 'error'; C.error = r.error; connectRender(); return; }
    C.step = 'otp'; C.error = (r.error || 'Code not accepted.') + (r.left != null ? ` ${r.left} attempt${r.left === 1 ? '' : 's'} left.` : ''); connectRender();
  } catch (e) { C.busy = false; C.step = 'otp'; C.error = e.message || 'The code was not accepted.'; connectRender(); }
}
function resumeApp(sub) {
  clearInterval(startConnectTimer.h); clearInterval(lockTick.h); S.connect = null; $('#nav').style.display = '';
  if (S.data) render(); else load(false);
  if (sub) go('more', sub);
}
const connectSkip = () => { hap('sel'); resumeApp(); };
const connectDone = () => { hap('ok'); resumeApp(); go('timetable'); };

function refreshSheetHtml() {
  const R = S.refresh || { steps: [] };
  const title = R.busy ? 'Refreshing your data' : (R.error ? 'Refresh finished with an error' : (R.result && R.result.throttled ? 'Refresh paused' : 'Refresh complete'));
  const steps = (R.steps || []).map((s, i) => `<div class="step"><span class="num ${s.st}">${s.st === 'ok' ? '✓' : s.st === 'busy' ? '…' : s.st === 'bad' ? '!' : (i + 1)}</span><div><div class="t">${esc(s.t)}</div>${s.d ? `<div class="s">${esc(s.d)}</div>` : ''}</div></div>`).join('');
  const res = R.result;
  let summary = '';
  if (res) {
    const last = res.lastSynced ? kday(res.lastSynced) + ' KST' : 'Not yet';
    summary = `<div style="margin-top:12px">
      <div class="refresh-kv"><span>Last synced</span><b>${esc(last)}</b></div>
      <div class="refresh-kv"><span>Portal items</span><b>${res.portal == null ? '—' : res.portal}</b></div>
      <div class="refresh-kv"><span>E-class items</span><b>${res.eclass == null ? '—' : res.eclass}</b></div>
      <div class="refresh-kv"><span>Campus boards</span><b>${res.boards == null ? '—' : res.boards}</b></div></div>`
      + (res.throttled ? `<div class="banner warning" style="margin:12px 0 0"><div class="bt2"><b>Too soon to sync again</b><span>Next allowed at ${esc(kclock(res.next) || 'a later time')} KST. Showing the latest saved data. The app did not retry the portal login.</span></div></div>` : '')
      + (res.errors && res.errors.length ? `<div class="banner danger" style="margin:12px 0 0"><div class="bt2"><b>Some parts failed</b><span>${esc(res.errors.join(' · '))}</span></div></div>` : '');
  }
  if (R.error) summary += `<div class="banner danger" style="margin:12px 0 0"><div class="bt2"><b>Couldn't finish</b><span>${esc(R.error)}</span></div></div>`;
  return `<div class="sh-hero" style="--c:var(--color-brand-violet)"><div class="k" id="sheetTitle">Refresh my data</div><h3>${title}</h3><p>This pulls your portal and e-class now, then reloads the boards. The app never retries a portal sign-in on its own.</p></div>
    <div class="refresh-card" style="padding:8px 2px 0">${steps}${summary}
      ${R.busy ? '<div style="display:flex;justify-content:center;padding:16px"><span class="spin2"></span></div>' : `<button class="btn full" data-act="refreshdata" style="margin-top:16px">Refresh again</button><button class="btn ghost full" data-act="closesheet" style="margin-top:8px">Close</button>`}
    </div>`;
}
function paintRefresh() { if (S.refresh) openSheet(refreshSheetHtml()); }
function showRefreshPreset(kind) {
  const now = new Date().toISOString();
  if (kind === 'busy') S.refresh = { busy: true, steps: [{ t: 'Requesting a fresh portal & e-class sync', st: 'ok', d: 'Reached the school servers' }, { t: 'Loading e-class courses and assignments', st: 'busy', d: 'This can take a moment' }], result: null, error: null };
  else S.refresh = { busy: false, steps: [{ t: 'Portal & e-class sync', st: 'ok', d: 'Completed' }, { t: 'Campus boards', st: 'ok', d: 'Checked' }], result: { lastSynced: now, portal: 24, eclass: 18, boards: 6, errors: [] }, error: null };
  paintRefresh();
}
async function refreshData() {
  if (S.refresh && S.refresh.busy) return;
  S.refresh = { busy: true, steps: [{ t: 'Requesting a fresh portal & e-class sync', st: 'busy', d: 'One request, no automatic retries' }], result: null, error: null };
  paintRefresh(); render();
  const step = (t, st, d) => { const steps = S.refresh.steps.map(s => s.st === 'busy' && st !== 'busy' ? { ...s, st: 'ok' } : s); steps.push({ t, st, d }); S.refresh.steps = steps; paintRefresh(); };
  try {
    const r = await api('/api/sync', {});
    if (S.data && r.privateSync) S.data.state.privateSync = r.privateSync;
    if (r.status === 'needs_password' || r.error === 'needs_password') { S.refresh.busy = false; closeSheet(); askPassword('sync'); return; }
    if (r.error === 'locked' || r.error === 'wrong' || r.status === 'login_blocked') { S.refresh.busy = false; closeSheet(); showLogin('login_blocked', r.message || ''); return; }
    if (r.status === 'otp_needed' || r.again) { S.refresh.busy = false; closeSheet(); toast('Enter your Google Authenticator code for e-class'); showConnect(); return; }
    if (r.throttled) {
      S.refresh.steps[0] = { t: 'Portal sync is rate-limited', st: 'warn', d: 'The previous request was recent. Saved data is still shown.' };
      S.refresh.result = { throttled: true, next: r.nextAllowedAt || (r.privateSync && r.privateSync.nextAllowedAt) };
    } else if (r.skipped) {
      S.refresh.steps[0] = { t: 'A sync is already running', st: 'warn', d: 'Waiting for the current request to finish' };
    } else if (r.ok === false) {
      S.refresh.steps[0] = { t: 'Portal sync did not finish', st: 'bad', d: (r.privateSync && r.privateSync.message) || r.error || 'Sync failed' };
      S.refresh.result = { errors: [(r.privateSync && r.privateSync.message) || r.error || 'Sync failed'] };
    } else {
      S.refresh.steps[0] = { t: 'Portal data requested', st: 'ok', d: r.status === 'ok' ? 'Portal answered' : (r.status || 'Requested') };
      if (r.continue || r.status === 'eclass_loading') {
        step('Loading e-class courses and assignments', 'busy', 'This happens in small steps');
        for (let i = 0; i < 15; i++) {
          const c = await api('/api/sync/continue', {});
          if (c.privateSync && S.data) S.data.state.privateSync = c.privateSync;
          if (c.again || (c.privateSync && c.privateSync.status === 'otp_needed')) { S.refresh.busy = false; closeSheet(); toast('E-class asks for an Authenticator code'); showConnect(); return; }
          if (!c.continue) {
            const msg = (c.privateSync && c.privateSync.message) || '';
            step(c.ok === false ? 'E-class sync stopped' : 'E-class data loaded', c.ok === false ? 'bad' : 'ok', msg);
            if (c.ok === false) S.refresh.result = { ...(S.refresh.result || {}), errors: [msg || c.error || 'E-class sync stopped'] };
            break;
          }
          if (c.busy) await new Promise(x => setTimeout(x, 2500));
          else { const last = S.refresh.steps[S.refresh.steps.length - 1]; last.d = (c.privateSync && c.privateSync.message) || last.d; paintRefresh(); }
        }
      }
    }
    step('Refreshing boards and your saved data', 'busy');
    const d = await api('/api/feed'); d._v = Date.now(); maybeSwitchStudent(d.me && d.me.studentId); S.data = d; if (d.invite) S.invite = { ...S.invite, ...d.invite };
    const ps = (d.state && d.state.privateSync) || {};
    const items = d.items || {};
    const res = S.refresh.result || {};
    res.lastSynced = ps.lastSynced || res.lastSynced;
    res.portal = (items.portal || []).length;
    res.eclass = (items.eclass || []).length;
    res.boards = (items.news || []).length + (items.scholar || []).length + (items.jobs || []).length;
    if (ps.message && ps.status === 'error') res.errors = (res.errors || []).concat(ps.message);
    S.refresh.result = res;
    step('Done', 'ok', res.throttled ? 'Showing saved data' : 'Everything we could update is on screen');
  } catch (e) {
    if (e.status === 401) { S.refresh.busy = false; closeSheet(); return; }
    if (e.status === 403) { S.refresh.busy = false; closeSheet(); gate(e.why); return; }
    S.refresh.error = e.message || 'The request failed.';
    const last = S.refresh.steps[S.refresh.steps.length - 1]; if (last && last.st === 'busy') last.st = 'bad';
  } finally {
    if (S.refresh) S.refresh.busy = false;
    paintRefresh();
    if ($('#nav').style.display !== 'none') render();
  }
}


// ---- password prompt ----
function askPassword(kind) {
  S.ppw = { kind, remember: false };
  openSheet(`<div class="sh-hero" style="--c:#7B3FE4"><div class="k">Password needed</div><h3>${kind === 'connect' ? 'Connect e-class' : 'Sync your portal'}</h3><p>You chose not to stay signed in, so the app needs your portal password for this one request. It is used once and not stored unless you switch Remember on.</p></div>
    <label class="fld" style="margin-top:16px"><span>Portal password</span><div class="lg-in"><input id="ppw" type="password" autocomplete="current-password" placeholder="Your portal password"><button type="button" class="lg-eye" data-act="ppweye" aria-label="Show password">${EYE}</button></div></label>
    <button class="act" data-act="ppwtoggle" style="margin-top:14px;height:auto;padding:8px 12px;color:var(--tx)"><span class="sw ${S.ppw.remember ? 'on' : ''}" id="ppwSw"></span> Remember (encrypted)</button>
    <div class="lg-err" id="ppwErr" role="alert"></div>
    <button class="btn full" style="margin-top:14px" data-act="ppwgo">Continue</button>`);
}
async function submitPassword() {
  const pw = ($('#ppw') || {}).value || ''; const err = $('#ppwErr');
  if (!pw) { if (err) err.textContent = 'Enter your password.'; return; }
  const { kind, remember } = S.ppw || {};
  const b = document.querySelector('[data-act="ppwgo"]'); if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>Working…'; }
  if (kind === 'connect') { closeSheet(); S.connect = S.connect || { step: 'start' }; connectStart(pw); return; }
  try {
    const r = await api('/api/sync', { password: pw, remember: !!remember });
    if (S.data) S.data.state.privateSync = r.privateSync || S.data.state.privateSync;
    closeSheet(); hap('ok');
    if (r.status === 'needs_password') { askPassword('sync'); return; }
    if (r.error === 'locked' || r.error === 'wrong') { toast(r.message || 'Sign-in is paused to protect your account.'); }
    else if (r.ok === false) toast(r.privateSync && r.privateSync.message || 'Sync failed');
    else toast(r.throttled ? 'Next sync allowed later' : 'Syncing…');
    if (r.continue) runContinue();
    render();
  } catch (e) {
    if (b) { b.disabled = false; b.textContent = 'Continue'; }
    if (err) err.textContent = e.status === 429 ? 'Sign-in is paused to protect your account. Try again later.' : (e.body && e.body.message) || e.message || 'Request failed';
  }
}

// ---- account & privacy ----
async function loadAccount() { try { S.acct = await api('/api/account'); } catch { S.acct = S.acct || {}; } }
async function forgetPassword() {
  hap('medium');
  try { await api('/api/account/forget-password', {}); if (S.acct) S.acct.savedPassword = false; toast('Saved password removed'); render(); }
  catch { toast('Could not remove it. Try again.'); }
}
async function disconnectEclass() {
  hap('medium');
  try { await api('/api/eclass/disconnect', {}); if (S.acct) S.acct.eclass = { connected: false }; toast('E-class disconnected'); render(); }
  catch { toast('Could not disconnect. Try again.'); }
}
function deleteSheet() {
  openSheet(`<div class="sh-hero danger"><div class="k">This cannot be undone</div><h3>Delete my account &amp; data</h3><p>Every row the app stores for you is erased: student ID, saved password, e-class sessions, timetable, grades, attendance, assignments, notices, contacts and settings. For your safety, deletion only works within 10 minutes of opening the app from Telegram.</p></div>
    <label class="fld" style="margin-top:16px"><span>Type DELETE to confirm</span><input id="delWord" autocomplete="off" autocapitalize="characters" placeholder="DELETE"></label>
    <button class="btn danger full" data-act="delaccount" id="delGo" style="margin-top:14px" disabled>Delete everything</button>
    <p class="note" style="margin-top:10px">Your Telegram account and the bot stay. Only this app's data is deleted. A one-way hash of your student ID is kept to stop password lockout attacks (no personal data).</p>`);
}
async function deleteAccount() {
  const w = ($('#delWord') || {}).value || ''; const b = $('#delGo');
  if (w !== 'DELETE') { toast('Type DELETE to confirm'); return; }
  if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>Deleting…'; }
  try {
    await api('/api/account/delete', { confirm: 'DELETE' });
    Sess.clear(); closeSheet(); S.data = null; S.acct = null; S.celebrated = false; hap('ok');
    showConsent('Your account and data were deleted.');
  } catch (e) { hap('error'); const j = e.body || {}; toast(j.error === 'stale' ? 'Reopen the app from Telegram, then delete within 10 minutes.' : 'Delete failed. Try again.'); if (b) { b.disabled = false; b.textContent = 'Delete everything'; } }
}

// ---- gate ----
function gate(why) {
  $('#nav').style.display = 'none'; S.loading = false;
  view.innerHTML = `<div class="gate in"><img src="/img/avatar_640.svg" alt=""><h2>Open from<br>${botHandle()}</h2><p>${why === 'forbidden' ? 'This app only opens with a valid Telegram session.' : 'This is a student-made mini app. Launch it from the Telegram bot to sign in.'}</p><span class="badge-un">Unofficial app</span></div>`;
}

// ---- boot ----
async function boot() {
  if (!initData && !DEMO) return gate();
  let me = null;
  try { me = await api('/api/me'); } catch (e) { if (e.status === 403) return gate(e.why); }
  S.me = me || {};
  claimStartRef();
  if (!DEMO) { await Sess.load(); }
  if (S.me.consent === false || Q.get('tab') === 'consent' || Q.has('consent')) return showConsent();
  if (Q.get('tab') === 'login') return showLogin(Q.get('why') || '');
  if (!DEMO && (!Sess.t || S.me.signedIn === false)) { if (Sess.t) Sess.clear(); return showLogin(Sess.t ? 'session expired' : ''); }
  if (Q.get('tab') === 'connect') { await load(true); return showConnect(); }
  await load(true);
  if (Q.get('connect') === 'eclass') showConnect();
  else if (Q.get('open') === 'invite') maybeInvitePrompt(false);
  else if (S.data && (S.data.state.privateSync || {}).lastSynced && S.sub !== 'invite' && Q.get('tab') !== 'invite') maybeInvitePrompt(false);
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-asg],[data-asgc],[data-back],[data-sfdel],[data-mail],[data-cct],[data-tpl],[data-lang],[data-mailact],[data-cdel],[data-v],[data-go],[data-act],[data-alert],[data-id],[data-open],[data-cls],[data-course],[data-sub],[data-day],[data-cal],[data-calm],[data-sort]'); if (!t) return;
  if (t.closest('#nav')) { go(t.dataset.v); return; }
  if (t.dataset.asg) { S.asgId = t.dataset.asg; S.asgOrig = false; closeSheet(); if (S.sub !== 'assignments') S.asgFrom = S.asgFrom || 'more'; go('more', 'assignment'); return; }
  if (t.dataset.asgc != null) { S.asgCourse = t.dataset.asgc || null; S.seg.asg = S.asgCourse ? 'all' : S.seg.asg; if (!S.sub || S.sub !== 'assignments') S.asgFrom = 'more'; closeSheet(); if (S.sub === 'assignments') { hap('sel'); render(); } else go('more', 'assignments'); return; }
  if (t.dataset.back) { const b = t.dataset.back; b === 'home' ? go('home') : b === 'more' ? go('more') : go('more', b); return; }
  if (t.dataset.sfdel) { S.sm.files.splice(+t.dataset.sfdel, 1); hap('light'); render(); return; }
  const sg = t.closest('[data-seg]'); if (sg && t.dataset.v) { hap('sel'); S.seg[sg.dataset.seg] = t.dataset.v; render(); return; }
  if (t.dataset.go) { const [v, sub] = t.dataset.go.split(':'); if (sub === 'assignments') { S.asgFrom = S.view === 'home' ? 'home' : 'more'; S.asgCourse = null; } closeSheet(); go(v, sub || null); return; }
  if (t.dataset.sub === 'submit' && (!S.sm || S.sm.for !== S.asgId || ['done', 'handoff', 'error'].includes(S.sm.step))) S.sm = { for: S.asgId, step: 'form', files: [], text: '', comment: '' };
  if (t.dataset.sub === 'assignments') { S.asgFrom = 'more'; S.asgCourse = null; }
  if (t.dataset.sub != null) { go('more', t.dataset.sub || null); return; }
  if (t.dataset.day) { hap('sel'); S.ttDay = t.dataset.day; render(); return; }
  if (t.dataset.cal) { hap('sel'); S.calSel = t.dataset.cal; render(); return; }
  if (t.dataset.calm) { hap('sel'); const [y, m] = S.calMonth.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(t.dataset.calm), 1)); S.calMonth = d.toISOString().slice(0, 7); render(); return; }
  if (t.dataset.sort) { hap('sel'); S.sort = t.dataset.sort; render(); return; }
  if (t.dataset.mail != null) { e.stopPropagation(); closeSheet(); compose({ course: t.dataset.mail }); return; }
  if (t.dataset.cct === '__blank') { compose(); return; }
  if (t.dataset.cct) { const c = contacts().find(x => x.id === t.dataset.cct); if (c) { closeSheet(); compose({ contact: c }); } return; }
  if (t.dataset.tpl) { hap('sel'); applyTpl(t.dataset.tpl, S.mail.lang); render(); return; }
  if (t.dataset.lang) { hap('sel'); applyTpl(S.mail.tpl, t.dataset.lang); render(); return; }
  if (t.dataset.mailact) { mailAct(t.dataset.mailact); return; }
  if (t.dataset.cdel) { saveContacts((S.contacts || []).filter(x => x.id !== t.dataset.cdel)); return; }
  if (t.dataset.act === 'otp') { const c = (($('#otp') || {}).value || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) { toast('Enter the 6-digit code'); hap('error'); return; } t.disabled = true; t.textContent = 'Checking…';
    try { const r = await api('/api/otp', { code: c }); if (r.continue) { toast('Code accepted. Connecting e-class…'); hap('ok'); await load(); runContinue(); return; } else if (r.again) { toast('Code accepted. Enter the next code'); hap('ok'); } else if (r.ok === false) { toast(r.wrong ? 'Wrong code, try the next one' : (r.error || 'Code not accepted')); hap('error'); } else { toast('E-class connected'); hap('ok'); } } catch (er) { toast(er.message); hap('error'); }
    await load(); return; }
  if (t.dataset.act === 'aisend') { aiSend(); return; }
  if (t.dataset.act === 'pweye') { const i = $('#lgPw'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.innerHTML = show ? EYE_OFF : EYE; t.setAttribute('aria-pressed', show); t.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); hap('sel'); return; }
  if (t.dataset.act === 'signout') { signOut(); return; }
  if (t.dataset.act === 'asgorig') { hap('sel'); S.asgOrig = !S.asgOrig; render(); return; }
  if (t.dataset.act === 'asgsort') { hap('sel'); S.asgDesc = !S.asgDesc; render(); return; }
  if (t.dataset.act === 'subreview') { hap('medium'); S.sm.step = 'confirm'; render(); scrollTo({ top: 0 }); return; }
  if (t.dataset.act === 'subedit' || t.dataset.act === 'subretry') { hap('sel'); S.sm.step = 'form'; render(); return; }
  if (t.dataset.act === 'subgo') { hap('heavy'); subGo(); return; }
  if (t.dataset.act === 'copysubtext') { try { await navigator.clipboard.writeText(S.sm.text); toast('Text copied'); hap('ok'); } catch { toast('Copy failed'); } return; }
  if (t.dataset.act === 'addcontact') { addContactSheet(); return; }
  if (t.dataset.act === 'savecontact') { const f = n => ($('#c_' + n) || {}).value || ''; const c = { id: Math.random().toString(36).slice(2, 10), name: f('name').trim(), email: f('email').trim(), role: f('role').trim(), course: f('course').trim() }; if (!c.name) { toast('Name is required'); hap('error'); return; } if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) { toast('Check the email address'); hap('error'); return; } closeSheet(); saveContacts((S.contacts || []).concat(c)); return; }
  if (t.dataset.cls) { classSheet(t.dataset.cls); return; }
  if (t.dataset.course) { courseSheet(t.dataset.course); return; }
  if (t.dataset.id) { const it = findItem(t.dataset.id); if (it) itemSheet(it); return; }
  if (t.dataset.open) { hap('medium'); tg && tg.openLink ? tg.openLink(t.dataset.open) : open(t.dataset.open, '_blank', 'noopener'); return; }
  if (t.dataset.alert) { const k = t.dataset.alert; const v = !(S.data.state.alerts[k] !== false); S.data.state.alerts[k] = v; render(); hap('light'); try { S.data.state = (await api('/api/state', { alerts: { [k]: v } })).state; } catch { toast('Save failed'); S.data.state.alerts[k] = !v; render(); } return; }
  const a = t.dataset.act;
  if (a === 'consentagree') { acceptConsent(); return; }
  if (a === 'consentnotice') { openSheet(PRIVACY_HTML); return; }
  if (a === 'keeptoggle') { S.login.keep = !(S.login.keep !== false); t.setAttribute('aria-checked', S.login.keep); const sw = t.querySelector('.sw'); if (sw) sw.classList.toggle('on', S.login.keep); const sm = t.querySelector('.lks small'); if (sm) sm.textContent = S.login.keep ? '30 days. Your password is encrypted so sync can run for you.' : '12 hours. Each sync will ask for your password once.'; hap('sel'); return; }
  if (a === 'inviteshare') { shareInvite(); return; }
  if (a === 'invitecopy') { copyInvite(false); return; }
  if (a === 'invitecopytext') { copyInvite(true); return; }
  if (a === 'inviteqr') { qrSheet(); return; }
  if (a === 'eclassconnect') { closeSheet(); showConnect(); return; }
  if (a === 'connectstart') { connectStart(); return; }
  if (a === 'connectotp') { submitConnectOtp(); return; }
  if (a === 'connectskip') { connectSkip(); return; }
  if (a === 'connectdone') { connectDone(); return; }
  if (a === 'ppweye') { const i = $('#ppw'); if (!i) return; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.innerHTML = show ? EYE_OFF : EYE; return; }
  if (a === 'ppwtoggle') { S.ppw.remember = !S.ppw.remember; const sw = $('#ppwSw'); if (sw) sw.classList.toggle('on', S.ppw.remember); hap('sel'); return; }
  if (a === 'ppwgo') { submitPassword(); return; }
  if (a === 'forgetpw') { forgetPassword(); return; }
  if (a === 'eclassreconnect') { showConnect(); return; }
  if (a === 'eclassdisconnect') { disconnectEclass(); return; }
  if (a === 'deleteaccount') { deleteSheet(); return; }
  if (a === 'delaccount') { deleteAccount(); return; }
  if (a === 'unofficial') { openSheet(`<div class="sh-hero"><div class="k">About this app</div><h3>Unofficial student app</h3><p>${UNOFFICIAL}</p></div><div class="pn" style="padding:8px 2px"><p>Made by Ali, a Kyungsung student, for other students. It is not affiliated with, endorsed by, or supported by Kyungsung University. Campus boards are read publicly; your portal and e-class data comes from your own account.</p></div>`); return; }
  if (a === 'refresh') { hap('medium'); load('force'); }
  if (a === 'refreshdata') { hap('medium'); closeSheet(); refreshData(); return; }
  if (a === 'closesheet') { closeSheet(); return; }
  if (a === 'navback') { if (S.sub === 'compose') go('more', 'contacts'); else if (S.sub === 'submit') go('more', 'assignment'); else if (S.sub === 'assignment') go('more', 'assignments'); else if (S.sub === 'assignments' && S.asgFrom === 'home') go('home'); else if (S.sub) go('more'); else go('home'); return; }
  if (a === 'syncsheet') syncSheet();
  if (a === 'pause') { const v = !S.data.state.paused; S.data.state.paused = v; render(); hap('medium'); try { S.data.state = (await api('/api/state', { paused: v })).state; toast(v ? 'Notifications paused' : 'Notifications on'); } catch { toast('Save failed'); } render(); }
  if (a === 'sync') { hap('medium'); try { const r = await api('/api/sync', {}); if (r.status === 'needs_password') { closeSheet(); askPassword('sync'); return; } S.data.state.privateSync = r.privateSync; const hm = t => t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) : ''; if (r.throttled) { hap('warning'); toast('Too soon — next sync allowed at ' + hm(r.nextAllowedAt || r.privateSync.nextAllowedAt) + ' KST' + (r.eclassConnected === false ? ' (Connect e-class available again shortly)' : '')); } else if (r.skipped) { toast('A sync is already running'); } else if (r.ok === false) { hap('error'); toast(r.privateSync.message || 'Sync failed'); } else { hap('ok'); toast(r.status === 'otp_needed' ? 'Enter your Google Authenticator code for e-class' : r.continue ? 'Portal synced. Loading e-class…' : 'Sync complete'); if (r.continue) runContinue(); } } catch { hap('error'); toast('Sync request failed'); } closeSheet(); render(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button') { e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => { if (e.target.id === 'ckAgree' || e.target.id === 'ckAge') { if (S.consent) S.consent[e.target.id === 'ckAgree' ? 'agree' : 'age'] = e.target.checked; updateConsentBtn(); return; } if (e.target.id === 'sfile') { const fs = [...e.target.files]; const bad = fs.filter(f => !DOCS.test(f.name) && !/^image\//.test(f.type)); const big = fs.filter(f => f.size > MAXF); S.sm.files = S.sm.files.concat(fs.filter(f => !bad.includes(f))).slice(0, 10); if (bad.length) toast(bad.length + ' file type not allowed'); else if (big.length) toast('A file is over 100 MB'); hap(bad.length || big.length ? 'warning' : 'light'); render(); return; } if (e.target.id === 'sortSel') { hap('sel'); S.sort = e.target.value; render(); } });
document.addEventListener('input', e => { const oi = e.target.dataset && e.target.dataset.otpi;
  if (oi != null) { const v = (e.target.value || '').replace(/\D/g, '').slice(-1); e.target.value = v; if (v && +oi < 5) { const n = document.querySelector(`[data-otpi="${+oi + 1}"]`); if (n) n.focus(); } return; }
  if (e.target.id === 'delWord') { const b = $('#delGo'); if (b) b.disabled = e.target.value !== 'DELETE'; return; }
  const sm = e.target.dataset && e.target.dataset.sm; if (sm) { S.sm[sm] = e.target.value; const b = document.querySelector('[data-act=subreview]'); if (b) b.disabled = !(S.sm.files.length || S.sm.text.trim()); return; } const m = e.target.dataset && e.target.dataset.mf; if (m) { S.mail[m] = e.target.value; return; } if (e.target.id === 'q') { S.q = e.target.value; clearTimeout(S.qt); S.qt = setTimeout(render, 140); } });
$('#sheetBg').onclick = closeSheet;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').classList.contains('open')) { e.preventDefault(); closeSheet(); } });
addEventListener('resize', moveNavPill);
(() => { let y0 = null, d = 0; const p = $('#ptr');
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && !$('#sheet').classList.contains('open') ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 == null) return; d = Math.max(0, Math.min(90, e.touches[0].clientY - y0)); p.style.height = d * .7 + 'px'; }, { passive: true });
  addEventListener('touchend', () => { if (y0 != null && d > 70) { hap('medium'); load('force'); } p.style.height = 0; y0 = null; d = 0; });
})();
// swipe-down to close sheet
(() => { let y0 = null; const sh = $('#sheet'); sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true }); sh.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 80) closeSheet(); y0 = null; }, { passive: true }); })();

// ---------- boot ----------
function applyTheme() { const th = Q.get('theme') || (tg && tg.colorScheme) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); document.documentElement.dataset.theme = th; try { const c = th === 'light' ? '#F3F1FF' : '#0B0820'; tg.setHeaderColor(c); tg.setBackgroundColor(c); tg.setBottomBarColor && tg.setBottomBarColor(c); } catch {} }
applyTheme();
if (Q.has('shot')) document.documentElement.classList.add('shot');
if (Q.get('safe')) document.documentElement.style.setProperty('--tg-safe-top', (+Q.get('safe') || 0) + 'px');
if (Q.get('asg')) { S.asgFrom = 'more'; }
if (tg) { tg.ready(); tg.expand(); try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch {} tg.onEvent && tg.onEvent('themeChanged', () => { applyTheme(); render(); });
  const safe = () => { try { const st = ((tg.safeAreaInset && tg.safeAreaInset.top) || 0) + ((tg.contentSafeAreaInset && tg.contentSafeAreaInset.top) || 0); document.documentElement.style.setProperty('--tg-safe-top', st + 'px'); } catch {} };
  safe(); tg.onEvent && ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged'].forEach(ev => tg.onEvent(ev, safe));
  tg.BackButton && tg.BackButton.onClick(() => { if ($('#sheet').classList.contains('open')) closeSheet(); else if (S.sub === 'compose') go('more', 'contacts'); else if (S.sub === 'submit') go('more', 'assignment'); else if (S.sub === 'assignment') go('more', 'assignments'); else if (S.sub === 'assignments' && S.asgFrom === 'home') go('home'); else if (S.sub) go('more'); else go('home'); }); }
setInterval(() => { if (!$('#sheet').classList.contains('open') && S.data && document.activeElement.id !== 'q' && !document.hidden) render(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - S.data._v > 5 * 6e4) load(true); });
window.__ks = { S, render, D };
boot();
})();
