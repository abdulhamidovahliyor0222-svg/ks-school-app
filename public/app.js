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
const S = { data: null, me: null, feedPre: null, acct: null, consent: null, connect: null, ppw: null, aLoading: 0, view: VIEWS_OK.includes(tabAlias) ? tabAlias : 'home', sub: Q.get('sub') || null, seg: {}, q: '', loading: true, err: null, sort: 'score', calSel: null, calMonth: null, celebrated: false, refresh: null, gradPlanOpen: false, userSync: false };
if (Q.get('seg') === 'day' || Q.get('seg') === 'week') S.seg.tt = Q.get('seg');
if (Q.get('seg')) S.seg.asg = Q.get('seg') === 'day' ? undefined : Q.get('seg');
if (['deadlines', 'calendar', 'attendance', 'settings', 'sync', 'contacts', 'compose', 'assignments', 'assignment', 'submit', 'account', 'invite', 'materials'].includes(Q.get('tab'))) { S.view = 'more'; S.sub = Q.get('tab'); }
if (Q.get('tab') === 'ai') { S.view = 'more'; S.sub = null; }
if (Q.get('tab') === 'privacy') { S.view = 'more'; S.sub = 'account'; }
if (Q.get('tab') === 'refresh') { S.view = Q.get('from') === 'more' ? 'more' : 'home'; if (!Q.get('open')) Q.set('open', 'refresh:' + (Q.get('rs') || 'busy')); }

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const I18 = (window.KSI && window.__KS_LOCALES) ? window.KSI.create(window.__KS_LOCALES, 'en') : null;
function tx(key, params) { return I18 ? I18.t(key, params) : ''; }
function currentLang() { return (I18 && I18.lang) || 'en'; }
function syncNavLabels() {
  document.querySelectorAll('[data-i18n]').forEach(el => { const s = tx(el.getAttribute('data-i18n')); if (s) el.textContent = s; });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { const s = tx(el.getAttribute('data-i18n-aria')); if (s) el.setAttribute('aria-label', s); });
}
function setAppLang(lang) {
  const Lx = (window.KSI && window.KSI.norm(lang)) || 'en';
  if (I18) I18.setLang(Lx);
  try { localStorage.setItem('ks_lang', Lx); } catch {}
  try { document.title = tx('app.name') || 'Korean Universities'; document.documentElement.lang = Lx === 'uz' ? 'uz-Latn' : Lx; } catch {}
  syncNavLabels();
  return Lx;
}
function applyLangFrom(me) {
  const q = Q.get('lang');
  let stored = '';
  try { stored = localStorage.getItem('ks_lang') || ''; } catch {}
  const tgLang = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || '';
  setAppLang(q || (me && me.lang) || stored || tgLang || 'en');
}
const DOW_EN = { Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat', Sun: 'sun' };
const MON_KEYS = ['', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function kstParts(d) {
  const dt = d instanceof Date ? d : new Date(d);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(dt);
  const g = typ => ((parts.find(p => p.type === typ) || {}).value || '');
  return { y: g('year'), m: +g('month'), d: g('day'), dow: DOW_EN[g('weekday')] || 'mon', hh: g('hour'), mm: g('minute') };
}
function tdate(d, opts) {
  try {
    const p = kstParts(d); const o = opts || {}; const bits = [];
    if (o.weekday === 'long') bits.push(tx('dow.' + p.dow) || p.dow);
    else if (o.weekday) bits.push(tx('dow.' + p.dow + 'Short') || p.dow);
    bits.push((p.d || '') + ' ' + (tx('month.' + (MON_KEYS[p.m] || 'jan') + 'Short') || ''));
    if (o.hour || o.minute) bits.push((p.hh || '00') + ':' + (p.mm || '00'));
    return bits.filter(Boolean).join(', ');
  } catch (e) { return String(d); }
}
function schoolName() { const u = (S.me && S.me.university) || {}; return u.nameEn || tx('app.schoolDefault'); }
function unofficial() { return tx('app.unofficial'); }
function ico(name, size) { const s = size || 24; return `<svg class="ico" width="${s}" height="${s}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`; }
function hideBrokenImg(el) { if (!el || el.tagName !== 'IMG') return; el.hidden = true; el.removeAttribute('src'); el.alt = ''; }
document.addEventListener('error', ev => hideBrokenImg(ev.target), true);
function imgOnErr() { return 'onerror="this.hidden=true;this.removeAttribute(\'src\')"'; }
function illo(name, size) { const s = size || 96; const cls = s <= 64 ? ' sm' : s >= 120 ? ' lg' : ''; return `<img class="illo-3d${cls}" src="/img/fluent/${name}.png" width="${s}" height="${s}" alt="" decoding="async" ${imgOnErr()}>`; }
function brandMark() { return `<div class="brand-mark lg-mark avatar"><img src="/promo/avatar_640.png" alt="" decoding="async" ${imgOnErr()}></div>`; }
function dowShort(k) { return tx('dow.' + k + 'Short') || DNAME[k] || k; }
function tabLabel(k) { return tx({ news: 'alerts.news', scholar: 'alerts.scholar', jobs: 'alerts.jobs', eclass: 'alerts.eclass', portal: 'alerts.portal' }[k] || '') || LABEL[k] || k; }
function fmtLeft(l) {
  if (!l) return '';
  if (l.ms < 0) return tx('common.overdue');
  const a = Math.abs(l.ms);
  const days = Math.floor(a / 864e5), hrs = Math.floor(a % 864e5 / 36e5), mins = Math.floor(a % 36e5 / 6e4);
  if (days) return tx('asg.leftDh', { d: days, h: hrs });
  if (hrs) return tx('asg.leftHm', { h: hrs, m: mins });
  return tx('asg.leftM', { m: mins });
}
function monthLong(m) { return tx('month.' + (MON_KEYS[m] || 'jan')) || ''; }
function fmtAttStatus(st) {
  const raw = String(st || '').trim();
  if (!raw) return '';
  const keyOf = tok => ({
    present: 'att.present', late: 'att.late', absent: 'att.absent', excused: 'att.excused',
    early: 'att.leftEarly', 'left early': 'att.leftEarly',
    '결석': 'att.absent', '지각': 'att.late', '출석': 'att.present', '조퇴': 'att.leftEarly', '인정': 'att.excused'
  })[tok];
  const parts = raw.split(/\s*[·•|,;]\s*/);
  const out = parts.map(p => {
    const s = p.trim(); if (!s) return '';
    const m = /^(present|late|absent|excused|early|left\s*early)\s+(\d+)$/i.exec(s);
    if (m) { const k = keyOf(m[1].toLowerCase().replace(/\s+/g, ' ')); return k ? `${tx(k)} ${m[2]}` : s; }
    const k = keyOf(s.toLowerCase()) || keyOf(s);
    return k ? tx(k) : s;
  }).filter(Boolean);
  return out.join(' · ') || raw;
}
function fmtItemType(t) {
  const k = String(t || '').toLowerCase();
  const map = { assignment: 'type.assignment', notice: 'type.notice', grade: 'type.grade', attendance: 'type.attendance', timetable: 'type.timetable', exam: 'type.exam', file: 'type.file', quiz: 'type.quiz' };
  return map[k] ? tx(map[k]) : (t || '');
}
function fmtItemStatus(st) {
  const s = String(st || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (/^(submitted|제출|완료|turned in)$/.test(low) || low === 'graded' || /채점/.test(s)) return low === 'graded' || /채점/.test(s) ? tx('asg.graded') : tx('asg.submitted');
  if (/^(unsubmitted|not submitted|미제출)$/.test(low)) return tx('asg.notSubmitted');
  if (/pending[_\s-]?review|pending$/.test(low)) return tx('asg.pendingReview');
  if (/^excused$|인정/.test(low)) return tx('att.excused');
  const att = fmtAttStatus(s);
  return att !== s || /present|late|absent|left early|결석|지각|출석|조퇴/i.test(s) ? att : s;
}
function monthYearLabel(y, m) { return tx('cal.monthYear', { month: monthLong(m), year: y }); }
function uniCatalog() { return window.__KS_UNIS || []; }
function uniRegions() { return window.__KS_REGIONS || []; }
function badgeName(id, fallback) { return (id && tx('invite.badge.' + id)) || fallback || ''; }

function botUsername() {
  const fromInv = S.invite && S.invite.username;
  const fromWin = typeof window !== 'undefined' && window.__KS_BOT_USERNAME;
  const fromMeta = typeof document !== 'undefined' && document.querySelector('meta[name="ks-bot"]') && document.querySelector('meta[name="ks-bot"]').content;
  return String(fromInv || fromWin || fromMeta || 'korean_universities_bot').replace(/^@/, '');
}
function botHandle() { return '@' + botUsername(); }
const hap = (k = 'light') => { try { const H = tg.HapticFeedback; k === 'ok' ? H.notificationOccurred('success') : k === 'error' || k === 'warning' ? H.notificationOccurred(k) : k === 'sel' ? H.selectionChanged() : H.impactOccurred(k); } catch {} };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); const sr = $('#sr'); if (sr) sr.textContent = m; clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); };
const ago = iso => { if (!iso) return tx('common.never'); const d = typeof iso === 'number' ? new Date(iso) : (L.parseDate(iso) || new Date(iso)); if (isNaN(d)) return String(iso); const m = Math.floor((Date.now() - d) / 6e4); if (m < 1) return tx('common.justNow'); if (m < 60) return tx('common.minutesAgo', { n: m }); const h = Math.round(m / 60); if (h < 24) return tx('common.hoursAgo', { n: h }); return tx('common.daysAgo', { n: Math.round(h / 24) }); };
const fmtMin = m => m == null ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const fmtDue = d => tdate(d, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' });
const shortDate = v => { const d = v && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.slice(0, 10) + 'T00:00:00Z') : null; if (!d || isNaN(d)) return v || ''; const y = d.getUTCFullYear() !== new Date().getUTCFullYear(); return tdate(d, { day: 'numeric', month: 'short', year: y ? 'numeric' : undefined, timeZone: 'UTC' }); };
const ABBR = { communication: 'Comm.', photography: 'Photo.', hospitality: 'Hosp.', management: 'Mgmt', preparation: 'Prep.', statistics: 'Stats', introduction: 'Intro.', destinations: 'Dest.', engineering: 'Eng.', essentials: 'Ess.', resources: 'Res.', resource: 'Res.', industry: 'Ind.', programming: 'Prog.', business: 'Bus.', international: 'Intl.', applied: 'Appl.', structures: 'Struct.', language: 'Lang.' };
const shortCourse = n => { const s = String(n || '').replace(/^mooc\s*\(?(.+?)\)?$/i, '$1'); if (s.length <= 16) return s; return s.replace(/[:/]/g, ' ').split(/\s+/).filter(w => w && !/^(of|and|to|in|the|for|&)$/i.test(w)).map(w => { const k = w.toLowerCase(); const a = ABBR[k] || (w.length > 9 ? w.slice(0, 5) + '.' : w); return w === w.toUpperCase() && w.length > 3 ? a.toUpperCase().replace(/\.$/, '.') : a; }).join(' '); };
const pct = v => v == null ? '—' : Math.round(v) + '%';
const I = { // Phosphor Bold via #i-* sprite (MIT, self-hosted)
  refresh: ico('refresh'),
  search: ico('search', 20),
  l: ico('caret-left'),
  r: ico('caret-right'),
  clock: ico('clock', 20),
  cal: ico('calendar', 20),
  check: ico('check', 20),
  sync: ico('sync'),
  gear: ico('gear'),
  user: ico('user'),
  flag: ico('flag', 20),
  mail: ico('envelope', 20),
  clip: ico('paperclip', 20),
  doc: ico('file', 20),
  ext: ico('external', 20),
  warn: ico('warning'),
  alarm: ico('bell-ring'),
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
const APPLOCK_SESS = 'ks_applock_ok';
const AppLock = {
  unlocked: false,
  load() { try { this.unlocked = sessionStorage.getItem(APPLOCK_SESS) === '1'; } catch { this.unlocked = false; } return this.unlocked; },
  mark() { this.unlocked = true; try { sessionStorage.setItem(APPLOCK_SESS, '1'); } catch {} },
  clear() { this.unlocked = false; try { sessionStorage.removeItem(APPLOCK_SESS); } catch {} },
};
function biometricApi() { try { const tw = window.Telegram && Telegram.WebApp; return (tw && tw.BiometricManager) || null; } catch { return null; } }
function biometricInit() {
  return new Promise(res => {
    const bm = biometricApi();
    if (!bm) return res(null);
    try {
      if (bm.isInited) return res(bm);
      const t = setTimeout(() => res(bm.isInited ? bm : null), 2000);
      bm.init(() => { clearTimeout(t); res(bm); });
    } catch { res(null); }
  });
}
function biometricName(bm) {
  const typ = (bm && bm.biometricType) || '';
  if (typ === 'face') return tx('applock.faceId');
  if (typ === 'finger') return tx('applock.fingerprint');
  return tx('applock.biometrics');
}
async function tryBiometricUnlock(reason) {
  const bm = await biometricInit();
  if (!bm || !bm.isBiometricAvailable) return { ok: false, unavailable: true, bm };
  const access = await new Promise(res => {
    try {
      if (bm.isAccessGranted) return res(true);
      bm.requestAccess({ reason: reason || tx('applock.unlockTitle') }, granted => res(!!granted));
    } catch { res(false); }
  });
  if (!access) return { ok: false, denied: true, bm };
  return await new Promise(res => {
    try { bm.authenticate({ reason: reason || tx('applock.unlockTitle') }, success => res({ ok: !!success, bm })); }
    catch { res({ ok: false, bm }); }
  });
}
function applockSubtitle() {
  const a = (S.me && S.me.applock) || {};
  if (!a.enabled) return tx('applock.off');
  return a.bio ? tx('applock.onBio', { bio: biometricName(biometricApi()) }) : tx('applock.onPin');
}
function pinDotsHtml(n) {
  return `<div class="applock-dots" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
}
function pinPadHtml(opts) {
  const bio = !!(opts && opts.bio);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', bio ? 'bio' : '', '0', 'del'];
  return `<div class="applock-pad" role="group" aria-label="${esc(tx('applock.enterPin'))}">${keys.map(k => {
    if (!k) return '<span></span>';
    if (k === 'bio') return `<button type="button" class="applock-bio" data-act="applockbio" aria-label="${esc(tx('applock.useBio', { bio: biometricName(biometricApi()) }))}">${ico('shield', 22)}</button>`;
    if (k === 'del') return `<button type="button" data-act="applockdel" aria-label="${esc(tx('common.back'))}">⌫</button>`;
    return `<button type="button" data-act="applockdig" data-d="${k}">${k}</button>`;
  }).join('')}</div>`;
}
function applockPaint() {
  const ui = S.pinUi || {};
  const dots = document.querySelector('.applock-dots');
  const err = $('#alErr');
  if (dots) dots.outerHTML = pinDotsHtml((ui.pin || '').length);
  if (err) err.textContent = ui.err || '';
}
function showAppLock(note) {
  $('#nav').style.display = 'none'; closeSheet();
  if (tg && tg.BackButton) tg.BackButton.hide();
  S.pinUi = (S.pinUi && S.pinUi.mode === 'unlock') ? S.pinUi : { mode: 'unlock', pin: '', err: note || '', busy: false };
  if (note) S.pinUi.err = note;
  const ui = S.pinUi;
  const a = (S.me && S.me.applock) || {};
  view.innerHTML = `<div class="applock-gate in">
    <div class="lg-orb a"></div><div class="lg-orb b"></div>
    <div class="applock-top">${brandMark()}${illo('locked', 72)}
      <h1>${esc(tx('applock.unlockTitle'))}</h1>
      <p>${esc(tx('applock.unlockHint'))}</p>
    </div>
    ${pinDotsHtml((ui.pin || '').length)}
    <p class="applock-err" id="alErr">${esc(ui.err || '')}</p>
    ${pinPadHtml({ bio: !!a.bio })}
    <p class="lg-foot">${ico('lock-key', 20)}<span>${esc(tx('applock.hint'))}</span></p>
  </div>`;
  scrollTo({ top: 0 });
  if (a.bio && !ui.askedBio) { ui.askedBio = true; setTimeout(() => applockBio(), 350); }
}
function openApplockSettings() {
  const a = (S.me && S.me.applock) || {};
  S.pinUi = a.enabled ? { mode: 'manage', inSheet: true } : { mode: 'set', pin: '', pending: '', err: '', inSheet: true, offerBio: true };
  showApplockSheet();
}
function showApplockSheet() {
  const ui = S.pinUi || {};
  const a = (S.me && S.me.applock) || {};
  const bioLbl = biometricName(biometricApi());
  if (ui.mode === 'manage') {
    openSheet(`<div class="applock-sheet">${illo('locked', 56)}<h3>${esc(tx('applock.title'))}</h3><p>${esc(tx('applock.manageHint'))}</p>
      <div class="glass rows" style="margin-top:16px;text-align:left">
        <button class="row" data-act="applocktogglebio"><div class="ic">${ico('shield', 20)}</div><div class="bd"><div class="t">${esc(tx('applock.useBio', { bio: bioLbl }))}</div><div class="s">${esc(a.bio ? tx('applock.bioOn') : tx('applock.bioOff'))}</div></div><span class="sw ${a.bio ? 'on' : ''}" role="switch" aria-checked="${a.bio}"></span></button>
        <button class="row" data-act="applockchangepin"><div class="ic">${ico('lock-key', 20)}</div><div class="bd"><div class="t">${esc(tx('applock.changePin'))}</div></div><span class="chev">${ICO.chev}</span></button>
        <button class="row" data-act="applockdisable"><div class="ic so">${ico('lock-key', 20)}</div><div class="bd"><div class="t" style="color:var(--red)">${esc(tx('applock.turnOff'))}</div></div></button>
      </div></div>`);
    return;
  }
  if (ui.mode === 'offerbio') {
    openSheet(`<div class="applock-sheet">${illo('locked', 56)}<h3>${esc(tx('applock.offerBio', { bio: bioLbl }))}</h3><p>${esc(tx('applock.offerBioHint'))}</p>
      <div class="applock-actions"><button class="btn full" data-act="applockenablebio">${esc(tx('applock.enableBio', { bio: bioLbl }))}</button>
      <button class="btn ghost full" data-act="applockskipbio">${esc(tx('applock.skipBio'))}</button></div></div>`);
    return;
  }
  const title = ui.mode === 'confirm' ? tx('applock.confirmTitle') : ui.mode === 'disable' ? tx('applock.turnOff') : ui.mode === 'current' ? tx('applock.currentPin') : tx('applock.setTitle');
  const hint = ui.mode === 'disable' ? tx('applock.turnOffHint') : ui.mode === 'current' ? tx('applock.currentPin') : tx('applock.setHint');
  openSheet(`<div class="applock-sheet">${illo('locked', 56)}<h3>${esc(title)}</h3><p>${esc(hint)}</p>${pinDotsHtml((ui.pin || '').length)}<p class="applock-err" id="alErr">${esc(ui.err || '')}</p>${pinPadHtml({ bio: false })}</div>`);
}
function applockDig(d) {
  const ui = S.pinUi || (S.pinUi = { mode: 'unlock', pin: '' });
  if (ui.busy || (ui.pin || '').length >= 4) return;
  ui.pin = (ui.pin || '') + d; ui.err = ''; hap('sel'); applockPaint();
  if (ui.pin.length === 4) applockSubmit();
}
function applockDel() {
  const ui = S.pinUi; if (!ui || ui.busy) return;
  ui.pin = (ui.pin || '').slice(0, -1); applockPaint();
}
async function applockSubmit() {
  const ui = S.pinUi; if (!ui || ui.busy) return;
  const pin = ui.pin || '';
  if (!/^\d{4}$/.test(pin)) return;
  if (ui.mode === 'current') {
    ui.current = pin; ui.pin = ''; ui.mode = 'set'; ui.err = '';
    return ui.inSheet ? showApplockSheet() : applockPaint();
  }
  if (ui.mode === 'set') {
    ui.pending = pin; ui.pin = ''; ui.mode = 'confirm'; ui.err = '';
    return ui.inSheet ? showApplockSheet() : applockPaint();
  }
  if (ui.mode === 'confirm') {
    if (pin !== ui.pending) { ui.err = tx('applock.mismatch'); ui.pin = ''; hap('error'); return ui.inSheet ? showApplockSheet() : applockPaint(); }
    ui.busy = true;
    try {
      const body = { pin }; if (ui.current) body.current = ui.current;
      const r = await api('/api/applock', body);
      AppLock.mark();
      S.me = S.me || {}; S.me.applock = { enabled: true, bio: !!r.bio, remaining: r.remaining };
      hap('ok'); toast(tx('applock.saved'));
      if (ui.offerBio) { ui.mode = 'offerbio'; ui.busy = false; ui.inSheet = true; return showApplockSheet(); }
      closeSheet(); if (!S.data) { $('#nav').style.display = ''; await load(true); } else render();
    } catch (e) {
      ui.busy = false; ui.pin = '';
      ui.err = (e.body && e.body.error === 'wrong') ? tx('applock.wrong') : tx('login.unreachable');
      hap('error'); ui.inSheet ? showApplockSheet() : applockPaint();
    }
    return;
  }
  if (ui.mode === 'disable') {
    ui.busy = true;
    try {
      await api('/api/applock/disable', { pin });
      AppLock.clear(); S.me = S.me || {}; S.me.applock = { enabled: false, bio: false };
      closeSheet(); hap('ok'); toast(tx('applock.offDone')); render();
    } catch (e) {
      ui.busy = false; ui.pin = '';
      ui.err = (e.body && e.body.error === 'wrong') ? tx('applock.wrong') : tx('login.unreachable');
      hap('error'); showApplockSheet();
    }
    return;
  }
  ui.busy = true;
  try {
    const r = await api('/api/applock/unlock', { pin });
    AppLock.mark();
    S.me = S.me || {}; S.me.applock = { enabled: true, bio: !!r.bio, remaining: r.remaining };
    hap('ok'); $('#nav').style.display = ''; await load(true);
  } catch (e) {
    ui.busy = false; ui.pin = '';
    if (e.status === 403 || (e.body && e.body.requireLogin) || e.status === 401 && e.body && e.body.error === 'auth') {
      AppLock.clear(); Sess.clear(); hap('error'); return showLogin(tx('applock.lockedOut'));
    }
    const left = e.body && e.body.remaining;
    ui.err = tx('applock.wrong') + (left != null ? ' ' + tx('applock.wrongLeft', { n: left }) : '');
    hap('error'); applockPaint();
  }
}
async function applockBio() {
  const r = await tryBiometricUnlock(tx('applock.unlockTitle'));
  if (r.ok) {
    AppLock.mark(); hap('ok'); closeSheet(); $('#nav').style.display = '';
    if (!S.data) await load(true); else render();
    return;
  }
  S.pinUi = S.pinUi || { mode: 'unlock', pin: '' };
  S.pinUi.err = (r.unavailable || r.denied) ? tx('applock.bioUnavailable') : tx('applock.bioFailed');
  applockPaint();
}
async function applockEnableBio(on) {
  try {
    if (on) {
      const r = await tryBiometricUnlock(tx('applock.unlockTitle'));
      if (!r.ok) { toast(r.unavailable || r.denied ? tx('applock.bioUnavailable') : tx('applock.bioFailed')); hap('error'); closeSheet(); render(); return; }
    }
    const st = await api('/api/applock/bio', { bio: !!on });
    S.me = S.me || {}; S.me.applock = { enabled: true, bio: !!st.bio, remaining: st.remaining };
    hap('ok'); closeSheet(); render();
  } catch { toast(tx('login.unreachable')); hap('error'); closeSheet(); render(); }
}
// Per-route wall-clock budgets. A real portal sync takes 10–25 s, so the old flat 15 s aborted
// successful syncs and then showed a timeout error while the server kept working.
// Portal login often takes longer than a short fetch abort. Never use a short cap on /api/login:
// aborting leaves the server lock held, and a retry becomes a 409 "already running".
const API_TIMEOUTS = { '/api/sync': 60000, '/api/sync/continue': 35000, '/api/eclass/connect': 30000, '/api/login': 90000, '/api/feed': 20000, '/private/eclass-ai': 25000 };
async function api(path, body, opts) {
  if (DEMO) return window.demoApi(path, body);
  const pth = String(path).split('?')[0];
  const ms = (opts && opts.timeout) || API_TIMEOUTS[pth] || 15000;
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ac ? setTimeout(() => ac.abort(), ms) : 0;
  try {
    const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': initData, 'x-session': Sess.t || '', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ac && ac.signal });
    const j = await r.json().catch(() => ({}));
    // quiet401: the caller handles a signed-out session itself (the startup feed prefetch must not clear the token or jump to sign-in).
    if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.why = j.why; e.status = r.status; e.body = j; if (r.status === 401 && j.error === 'auth' && path !== '/api/login' && !(opts && opts.quiet401)) { Sess.clear(); setTimeout(() => showLogin(j.why), 0); } throw e; }
    return j;
  } catch (e) {
    if (e && (e.name === 'AbortError' || e.message === 'The user aborted a request.')) { const err = new Error('timeout'); err.timeout = true; throw err; }
    throw e;
  } finally { if (t) clearTimeout(t); }
}

// ---------- derived data ----------
const all = () => S.data ? S.data.items : { news: [], scholar: [], jobs: [], eclass: [], portal: [] };
const priv = () => all().eclass.concat(all().portal);
let memo = { key: null };
function D() {
  const key = S.data ? S.data._v : 0; const minute = Math.floor(Date.now() / 6e4);
  if (memo.key === key && memo.minute === minute) return memo;
  try {
    const p = priv(); const C = L.courses(p); const tt = L.timetable(p);
    memo = { key, minute, C, tt, perf: L.performance(p), dl: L.deadlines(p), next: L.nextClass(tt), now: L.kstNow() };
  } catch (e) {
    try { console.error(e); } catch {}
    const emptyC = { list: [], find: () => null, color: () => '#8C87B8' };
    memo = { key, minute, C: emptyC, tt: [], perf: { rows: [], gpa: null, avg: null, attAvg: null, transcript: [], earned: 0 }, dl: [], next: null, now: L.kstNow() };
  }
  return memo;
}
function portalMe() { return (S.data && S.data.me) || (S.me && S.me.me) || S.me || {}; }
function studentName(fallback) {
  const me = portalMe();
  const n = L.displayName ? L.displayName(me, '', currentLang()) : (me.name || '');
  const tg = me.telegram_first_name || '';
  if (n && n !== tg) return n;
  return fallback || tx('app.student') || 'Student';
}
function roomText(raw) { return (L.formatRoom ? L.formatRoom(raw) : '') || raw || ''; }
function clearClientCaches() {
  S.data = null; S.invite = null; S.acct = null; S.contacts = null; S.asgId = null; S.err = null; S.feedPre = null; S.mat = null; memo.key = null;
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
// Source + freshness line for a section: both are known from the sync state, so nothing extra is requested.
function dataSrc(src) {
  const ps = (S.data && S.data.state.privateSync) || {};
  const t = ps.lastSynced ? (L.parseDate(ps.lastSynced) || new Date(ps.lastSynced)) : null;
  const at = t && !isNaN(t) ? t.getTime() : 0;
  const old = at > 0 && Date.now() - at > 864e5; // older than a day: say so, and warn
  const base = src === 'portal' ? 'Portal' : src === 'both' ? 'Both' : 'Eclass';
  const key = (old ? 'data.last' : 'data.updated') + base;
  return `<p class="src-line${old ? ' warn' : ''}">${esc(tx(key, { when: at ? ago(at) : tx('common.never') }))}</p>`;
}
function notices() {
  const a = all(); const p = priv().filter(i => ['notice', 'announcement'].includes(i.type));
  return p.concat(a.news, a.scholar, a.jobs).sort((x, y) => (L.parseDate(y.date) || new Date(y.ts || 0)) - (L.parseDate(x.date) || new Date(x.ts || 0)) || (y.ts || 0) - (x.ts || 0));
}
function isTranslated(it) {
  if (!it) return false;
  const ko = it.ko;
  if (ko && typeof ko === 'object') {
    for (const k of Object.keys(ko)) if (ko[k] && ko[k] !== it[k]) return true;
  }
  return !!it.tr;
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
const emptyBox = (title, msg, img = 'empty_state_800x600.svg') => `<div class="glass empty in"><img src="/img/${img}" alt="" decoding="async" ${imgOnErr()}><b>${esc(title)}</b><p>${esc(msg)}</p></div>`;
const skel = (n, h = 64) => Array.from({ length: n }, () => `<div class="sk" style="height:${h}px"></div>`).join('');
function syncState() {
  const ps = (S.data && S.data.state.privateSync) || {};
  const m = { ok: ['', tx('sync.synced', { when: ago(ps.lastSynced) })], requested: ['busy warn', tx('sync.requested')], running: ['busy', tx('sync.syncing')], otp_needed: ['bad', tx('sync.codeNeeded')], eclass_loading: ['busy', tx('sync.loadingEclass')], otp_expired: ['warn', tx('sync.codeExpired')], error: ['bad', tx('sync.failed')], idle: ['warn', tx('sync.notSynced')], needs_password: ['warn', tx('sync.passwordNotSet')], login_blocked: ['bad', tx('sync.loginPaused')] };
  const steps = L.syncProgress(ps.status); const cur = steps ? steps.findIndex(x => x.state === 'active') : -1;
  if (cur >= 0) m[ps.status] = ['busy', tx('sync.progressStep', { n: cur + 1, total: steps.length }) + ' · ' + tx(SYNC_STEP_KEYS[cur][0])];
  return { ps, cls: (m[ps.status] || m.idle)[0], txt: (m[ps.status] || m.idle)[1], steps, cur };
}
const SYNC_STEP_KEYS = [['sync.stepLogin', 'sync.stepLoginHint'], ['sync.stepCourses', 'sync.stepCoursesHint'], ['sync.stepEclass', 'sync.stepEclassHint']];
// Visible sync steps (logging in -> courses -> e-class), one short line each saying what the app will show. Doubles as onboarding.
function syncProgressHtml(s = syncState(), force) {
  if (!s.steps) { S.syncTracked = false; S.syncStart = null; S.syncPct = 0; S.userSync = false; return ''; }
  if (!force && !S.userSync) return ''; // background sync on app open stays non-blocking
  if (!S.syncTracked) { S.syncTracked = true; track('sync_progress', { force: true }); }
  if (!S.syncStart) { S.syncStart = Date.now(); S.syncPct = 0; }
  const prevPct = S.syncPct, onScreen = !!document.querySelector('.sync-prog');
  const m = L.syncMeter(s.ps.status, Date.now() - S.syncStart, S.syncPct); S.syncPct = m.pct;
  armSyncTick();
  // Card already on screen (a step change): no entrance animation; the bar starts at its old value and slides forward.
  if (onScreen && prevPct !== m.pct) requestAnimationFrame(() => requestAnimationFrame(() => { const f = document.querySelector('.sync-prog .sp-bar i'); if (f) f.style.transform = `scaleX(${m.pct / 100})`; }));
  const eta = m.stalled ? tx('sync.stalled') : tx('sync.eta', { n: m.leftS });
  return `<div class="card tight sync-prog${onScreen ? '' : ' in'}${m.stalled ? ' stalled' : ''}" role="status" aria-live="polite"><div class="card-h"><span class="title">${esc(tx('sync.progressTitle'))}</span><span class="badge tint-brand">${esc(tx('sync.progressStep', { n: s.cur + 1, total: s.steps.length }))}</span></div>
    <ol class="sp-steps">${s.steps.map((st, i) => `<li class="sp-step ${st.state}"${st.state === 'active' ? ' aria-current="step"' : ''}><i class="sp-dot" aria-hidden="true">${st.state === 'done' ? ico('check', 12) : ''}</i><div class="sp-tx"><b>${esc(tx(SYNC_STEP_KEYS[i][0]))}</b><span>${esc(tx(SYNC_STEP_KEYS[i][1]))}</span></div></li>`).join('')}</ol>
    <div class="sp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${m.pct}"><i style="transform:scaleX(${(onScreen ? prevPct : m.pct) / 100})"></i></div>
    <span class="sp-eta">${esc(eta)}</span>
    ${m.stalled ? `<button type="button" class="btn full sp-retry" data-act="sync">${esc(tx('sync.retry'))}</button>` : ''}</div>`;
}
// Slim, non-blocking status pill under the Home header: no scrim and no layer above the nav.
// Running -> "Up to date" for two seconds -> gone; a failure stays visible until the next sync.
function syncPillHtml(kind, text) {
  return `<div class="sync-pill ${kind}" role="status" aria-live="polite"><span class="dot" aria-hidden="true"></span><span>${esc(text)}</span></div>`;
}
function syncInlineHtml(s = syncState()) {
  if (S.userSync) return '';
  if (s.steps) return syncPillHtml('busy', tx('sync.updatingInline'));
  const p = S.syncPill;
  if (!p) return '';
  if (p.kind === 'done') return Date.now() < p.until ? syncPillHtml('done', tx('sync.upToDate')) : '';
  if (p.kind === 'error') return syncPillHtml('bad', tx('sync.unreachable'));
  return '';
}
function trackSyncPill(ps) {
  ps = ps || {};
  if (S.userSync) { S.syncPill = null; return; }
  if (['requested', 'running', 'eclass_loading', 'otp_needed'].includes(ps.status)) { S.syncPill = { kind: 'busy' }; return; }
  if (ps.status === 'error' || ps.status === 'login_blocked') { S.syncPill = { kind: 'error' }; return; }
  if (S.syncPill && S.syncPill.kind === 'busy') {
    const until = Date.now() + 2000;
    S.syncPill = { kind: 'done', until };
    clearTimeout(trackSyncPill.h);
    trackSyncPill.h = setTimeout(() => { if (S.syncPill && S.syncPill.kind === 'done' && Date.now() >= until) { S.syncPill = null; render(); } }, 2100);
  }
}
// Once a second, move the bar and the estimate in place (no re-render); past the 60s limit re-render once to show Retry.
function armSyncTick() {
  if (armSyncTick.h) return;
  armSyncTick.h = setInterval(() => {
    const s = syncState(); const card = document.querySelector('.sync-prog');
    if (!s.steps || !card) { clearInterval(armSyncTick.h); armSyncTick.h = 0; return; }
    const m = L.syncMeter(s.ps.status, Date.now() - (S.syncStart || Date.now()), S.syncPct); S.syncPct = m.pct;
    if (m.stalled && !card.classList.contains('stalled')) { render(); return; }
    const bar = card.querySelector('.sp-bar'), fill = bar && bar.firstElementChild, eta = card.querySelector('.sp-eta');
    if (fill) fill.style.transform = `scaleX(${m.pct / 100})`; if (bar) bar.setAttribute('aria-valuenow', m.pct);
    if (eta && !m.stalled) eta.textContent = tx('sync.eta', { n: m.leftS });
  }, 1000);
}
function hero({ kick, title, sub, art, extra = '', chip = true }) {
  const s = syncState();
  return `<header class="hero"><div class="orb"></div>${art ? `<img class="art" src="/img/${art}" alt="" decoding="async" onerror="this.remove()">` : ''}
  <div class="top">${chip ? `<button class="chip ${s.cls}" data-act="syncsheet"><span class="dot"></span>${esc(s.txt)}</button>` : '<span></span>'}<button class="iconbtn ${S.loading ? 'spinning' : ''}" data-act="refresh" aria-label="${esc(tx('home.refreshAria'))}">${I.refresh}</button></div>
  ${kick ? `<div class="kick">${kick}</div>` : ''}<h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}${extra}</header>`;
}
function banners() {
  const s = syncState(); let h = '';
  const otpLeft = s.ps.otpExpiresAt ? Date.parse(s.ps.otpExpiresAt) - Date.now() : 1;
  const ec = (S.data && S.data.eclass) || {};
  if (S.view !== 'more' && S.data && ec.connected === false && !['otp_needed', 'otp_expired', 'running', 'requested'].includes(s.ps.status)) {
    const expired = !!ec.expired;
    h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${esc(expired ? tx('home.reconnectEclass') : tx('home.connectEclass'))}</b><span>${esc(expired ? tx('home.reconnectHint') : tx('home.connectHint'))}</span></div><button class="btn btn-primary banner-cta" data-act="eclassconnect">${esc(tx('home.connectBtn'))}</button></div>`;
  }
  if (s.ps.status === 'otp_expired' || (s.ps.status === 'otp_needed' && otpLeft <= 0)) h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${esc(tx('home.codeExpiredTitle'))}</b><span>${esc(tx('home.codeExpiredHint'))}</span></div><button class="btn btn-primary banner-cta" data-act="eclassconnect">${esc(tx('home.requestNewCode'))}</button></div>`;
  else if (s.ps.status === 'otp_needed') h += `<div class="banner warning in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${esc(/one more code/i.test(s.ps.message || '') ? tx('home.codeAccepted') : tx('home.eclassNeedsCode'))}</b><span>${esc(/one more code/i.test(s.ps.message || '') ? tx('home.eclassOneMore') : tx('home.eclassEnterCode'))} <span id="otpcd" data-exp="${esc(s.ps.otpExpiresAt || '')}"></span></span><div style="display:flex;gap:8px;margin-top:8px"><input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="${esc(tx('connect.enterCode'))}" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1.5px solid var(--color-line);background:var(--color-surface);color:inherit;font:700 16px/20px var(--font-sans);letter-spacing:4px"><button class="btn btn-primary banner-cta" data-act="otp">${esc(tx('common.verify'))}</button></div></div></div>`;
  const errB = (title, msg, act) => `<div class="banner danger in"><span class="ic">${ICO.warn}</span><div class="bt2"><b>${title}</b>${msg ? `<span class="clamp2">${esc(msg)}</span>` : ''}</div>${act || ''}</div>`;
  if (s.ps.status === 'error') h += errB(esc(tx('home.syncFailed')), s.ps.message, `<button class="btn btn-primary banner-cta" data-act="refreshdata">${esc(tx('common.retry'))}</button>`);
  if (S.err) h += errB(esc(tx('home.refreshFailed')), S.err + ' · ' + tx('home.showingSaved'), `<button class="btn btn-primary banner-cta" data-act="refreshdata">${esc(tx('common.retry'))}</button>`);
  return h;
}
function classRow(c, i, live) {
  const col = D().C.color(c.name); const n = D().now;
  const prog = live && c.s != null && c.e ? Math.max(0, Math.min(100, (n.mins - c.s) / (c.e - c.s) * 100)) : null;
  return `<div role="button" tabindex="0" class="row ${live ? 'live' : ''} in" style="animation-delay:${i * 40}ms" data-cls="${esc(c.id)}"><span class="stripe" style="background:${col};color:${col}"></span><div class="time">${fmtMin(c.s) || esc(c.start)}<small>${fmtMin(c.e) || esc(c.end || '')}</small>${live ? `<span class="nowpill">${esc(tx('common.now'))}</span>` : ''}</div><div class="bd"><div class="t">${esc(c.name)}</div><div class="s">${esc([c.room && roomText(c.room), c.professor].filter(Boolean).join(' · ') || tx('common.roomTba'))}</div>${prog != null ? `<div class="prog"><i style="width:${prog}%"></i></div>` : ''}</div><button class="mailbtn" data-mail="${esc(c.name)}" aria-label="${esc(tx('sheet.emailProfessor'))}">${I.mail}</button></div>`;
}
function dlRow(it, i) {
  const col = D().C.color(it.course);
  return `<button class="row in" style="animation-delay:${i * 40}ms" ${it.type === 'assignment' ? 'data-asg' : 'data-id'}="${esc(it.tab)}::${esc(it.id)}"><span class="stripe" style="background:${col};color:${col}"></span><div class="bd"><div class="t">${esc(it.title)}</div><div class="s">${esc(it.course || tabLabel(it.tab))} · ${esc(fmtDue(it.l.d))}</div></div><span class="badge ${it.l.level}">${esc(it.l.ms < 0 ? tx('common.overdue') : fmtLeft(it.l))}</span></button>`;
}
function noteRow(it, i) {
  const right = it.type === 'grade' && it.score ? `<div class="grade">${esc(it.score)}</div>` : isNew(it) ? `<span class="newdot" aria-label="${esc(tx('common.new'))}"></span>` : '';
  return `<button class="row in" style="animation-delay:${Math.min(i, 10) * 30}ms" data-id="${esc(it.tab)}::${esc(it.id)}"><div class="ic"><img src="/img/${ICON[it.tab]}" alt="" decoding="async" ${imgOnErr()}></div><div class="bd"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || tabLabel(it.tab), shortDate(it.date)].filter(Boolean).join(' · '))}</div></div>${right}</button>`;
}

// ---------- views ----------
const greet = () => { const h = Math.floor(D().now.mins / 60); return h < 5 ? tx('home.kickerLate') : h < 12 ? tx('home.kickerMorning') : h < 18 ? tx('home.kickerAfternoon') : tx('home.kickerEvening'); };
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
const HOME_ILLO = `<div class="illo">${illo('school', 96)}</div>`;
const ICO = {
  doc: ico('file', 20),
  book: ico('book-open', 20),
  bell: ico('bell', 20),
  cal: ico('calendar', 20),
  user: ico('user', 20),
  link: ico('link', 20),
  refresh: ico('refresh', 20),
  gear: ico('gear', 20),
  mail: ico('envelope', 20),
  share: ico('share', 20),
  copy: ico('copy', 20),
  qr: ico('qr', 20),
  users: ico('users', 20),
  flag: ico('flag', 20),
  grades: ico('chart', 20),
  chev: ico('caret-right', 20),
  warn: ico('warning', 20),
};
const tileIcon = (name, tint) => `<span class="tile ${tint}"><span class="ic">${ICO[name] || ICO.doc}</span></span>`;
function dueBadge(it) {
  const l = it && it.l; if (!l) return ['tint-info', ''];
  if (l.ms < 0) return ['tint-danger', tx('common.overdue')];
  if (l.ms < 864e5) return ['tint-danger', l.ms < 12 * 36e5 ? fmtLeft(l) : tx('common.days', { n: 1 })];
  const days = Math.ceil(l.ms / 864e5);
  return [days <= 3 ? 'tint-warning' : 'tint-info', tx('common.days', { n: days })];
}
function pageHead({ title, sub, back, extra = '', refresh = true }) {
  const backBtn = back ? `<button type="button" class="ph-back" data-act="navback" aria-label="${esc(tx('common.back'))}">‹</button>` : '';
  const spin = (S.loading || (S.refresh && S.refresh.busy)) ? ' spinning' : '';
  const ref = refresh ? `<button class="iconbtn${spin}" data-act="refreshdata" aria-label="${esc(tx('home.refreshAria'))}">${I.refresh}</button>` : '<span style="width:44px"></span>';
  return `<header class="pagehead"><div class="ph-in">${backBtn}<div class="ph-titles"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${ref}</div>${extra}</header>`;
}
function riskText(x) {
  const att = /^Attendance (\d+)%$/.exec(x || ''); if (att) return tx('grades.attendance', { pct: att[1] });
  const miss = /^(\d+) missing$/.exec(x || ''); if (miss) return tx('grades.missingN', { n: +miss[1] });
  if (x === 'Low score') return tx('grades.lowScore');
  if (x === 'Dropping') return tx('grades.dropping');
  return x || '';
}
function uniId() { return ((S.me && S.me.university) || {}).id || ''; }
function loadGradPrefs(uni, rules, defaultPlanned) {
  let p = {};
  try { p = JSON.parse(localStorage.getItem('ks_grad') || '{}') || {}; } catch {}
  if (p.uni && uni && p.uni !== uni) p = {};
  const track = (rules.tracks || []).find(x => x.id === p.track) || (rules.defaultTrack ? (rules.tracks || []).find(x => x.id === rules.defaultTrack) : null);
  const required = Number(p.required) > 0 ? Number(p.required) : (track ? track.total : (rules.total || ''));
  const planned = (p.planned != null && p.planned !== '' && Number.isFinite(Number(p.planned))) ? Number(p.planned) : defaultPlanned;
  const pace = Number(p.pace) > 0 ? Number(p.pace) : 15;
  return { uni, track: p.track || (track && track.id) || '', required, planned, pace };
}
function saveGradPrefs(p) { if (Q.has('shot')) return; try { localStorage.setItem('ks_grad', JSON.stringify(p)); } catch {} }
function gradPlanText(plan) {
  if (!plan.required) return tx('grades.gradPlanEnterRequired');
  if (plan.remaining === 0) return tx('grades.gradDone');
  if (plan.moreSemesters === 0) return tx('grades.gradPlanDoneThis', { n: plan.planned });
  if (plan.moreSemesters == null) return tx('grades.gradPlanNeedPace');
  return tx('grades.gradPlanMore', { left: plan.afterThis, pace: plan.pace, n: plan.moreSemesters });
}
function currentGradState() {
  const uni = uniId();
  const required = Math.max(0, Number(($('#gradRequired') || {}).value) || 0);
  const planned = Math.max(0, Number(($('#gradPlanned') || {}).value) || 0);
  const pace = Math.max(0, Number(($('#gradPace') || {}).value) || 0);
  const on = document.querySelector('.grad-track.on');
  return { uni, track: on ? on.dataset.gradtrack : '', required, planned, pace };
}
function paintGradLive() {
  if (!L.graduationPlan) return;
  const P = D().perf;
  const st = currentGradState();
  saveGradPrefs(st);
  const plan = L.graduationPlan({ earned: P.earned || 0, required: st.required, planned: st.planned, pace: st.pace });
  const out = $('#gradOut'); if (out) out.textContent = gradPlanText(plan);
  const rem = $('#gradRemain'); if (rem) rem.textContent = st.required ? (plan.remaining === 0 ? tx('grades.gradDone') : tx('grades.gradRemaining', { n: plan.remaining })) : tx('grades.gradEditHint');
  const earned = $('#gradEarned'); if (earned) earned.textContent = st.required ? tx('grades.gradEarnedOf', { earned: plan.earned, required: st.required }) : String(plan.earned || 0);
  const ringEl = document.querySelector('#gradCard .ring .pr');
  const label = document.querySelector('#gradCard .ring .c');
  const size = 88, stroke = 8, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, plan.pct)) / 100);
  if (ringEl) { ringEl.dataset.off = String(off); ringEl.style.strokeDashoffset = off; }
  if (label) label.textContent = st.required ? Math.round(plan.pct) + '%' : '—';
}
const GRAD_TRACK_KEY = { general: 'gradTrackGeneral', nursing: 'gradTrackNursing', architecture: 'gradTrackArchitecture', pharmacyTransfer: 'gradTrackPharmacyT', pharmacy6: 'gradTrackPharmacy6' };
const GRAD_CAT_KEY = { gened: 'gradCatGened', majorFound: 'gradCatMajorFound', major: 'gradCatMajor', elective: 'gradCatElective', other: 'gradCatOther' };
const GRAD_CAT_ORDER = ['gened', 'majorFound', 'major', 'elective'];
function catCreditSum(by) {
  if (!by) return 0;
  let n = 0;
  for (const v of Object.values(by)) n += Number(v) || 0;
  return n;
}
function gradCard(P) {
  const uni = uniId();
  const rules = L.graduationRules ? L.graduationRules(uni) : { uni, tracks: [], total: null };
  const currentCr = (P.rows || []).reduce((a, r) => a + (r.credits || 0), 0);
  const prefs = loadGradPrefs(uni, rules, currentCr || 15);
  const plan = L.graduationPlan ? L.graduationPlan({ earned: P.earned || 0, required: prefs.required, planned: prefs.planned, pace: prefs.pace }) : { earned: P.earned || 0, required: prefs.required, remaining: 0, pct: 0 };
  const trackObj = (rules.tracks || []).find(x => x.id === prefs.track) || ((prefs.track || uni !== 'ks') ? null : (rules.tracks || [])[0]);
  const cats = trackObj && trackObj.categories;
  const byCat = P.earnedByCat;
  const catSum = catCreditSum(byCat);
  const earnedTotal = Number(P.earned) || 0;
  // A term-credit total with no course categories is not "0 earned" in each bucket.
  const hasSplit = catSum > 0;
  const showReqsOnly = !!(cats && earnedTotal > 0 && !hasSplit);
  const partial = !!(hasSplit && earnedTotal > catSum + 0.5);
  let catRows = '';
  if (cats) {
    catRows = GRAD_CAT_ORDER.map(id => {
      if (!cats[id]) return '';
      const label = esc(tx('grades.' + GRAD_CAT_KEY[id]));
      if (showReqsOnly) return `<div class="grad-cat"><div class="grad-cat-h"><span>${label}</span><b>${esc(tx('grades.gradCatNeed', { n: cats[id] }))}</b></div></div>`;
      const got = hasSplit ? (Number(byCat[id]) || 0) : 0;
      const pct = Math.min(100, got / cats[id] * 100);
      return `<div class="grad-cat"><div class="grad-cat-h"><span>${label}</span><b>${esc(tx('grades.gradCatOf', { earned: got, required: cats[id] }))}</b></div><div class="grad-bar" aria-hidden="true"><i style="width:${pct}%"></i></div></div>`;
    }).join('');
    if (hasSplit && Number(byCat.other) > 0) catRows += `<div class="grad-cat"><div class="grad-cat-h"><span>${esc(tx('grades.gradCatOther'))}</span><b>${esc(String(Number(byCat.other)))}</b></div></div>`;
  } else if (hasSplit) {
    catRows = Object.entries(byCat).map(([id, got]) => `<div class="grad-cat"><div class="grad-cat-h"><span>${esc(tx('grades.' + (GRAD_CAT_KEY[id] || 'gradCatOther')))}</span><b>${esc(String(got))}</b></div></div>`).join('');
  }
  const catNote = showReqsOnly ? `<p class="grad-note">${esc(tx('grades.gradCatNoSplit'))}</p>` : (partial ? `<p class="grad-note">${esc(tx('grades.gradCatPartial'))}</p>` : '');
  const tracks = (rules.tracks || []).map(x => `<button type="button" class="grad-track${prefs.track === x.id ? ' on' : ''}" data-gradtrack="${x.id}">${esc(tx('grades.' + (GRAD_TRACK_KEY[x.id] || x.id)))}</button>`).join('');
  const remainTxt = plan.required ? (plan.remaining === 0 ? tx('grades.gradDone') : tx('grades.gradRemaining', { n: plan.remaining })) : tx('grades.gradEditHint');
  const showGeneralNote = uni === 'ks' && (prefs.track === 'general' || !prefs.track);
  return `<section class="card grad-card" id="gradCard">
    <div class="card-h"><span class="title">${ico('cap', 20)}${esc(tx('grades.gradTitle'))}</span></div>
    <div class="grad-top">${ring(plan.pct, 88, 8, 'var(--color-brand-violet)', plan.required ? Math.round(plan.pct) + '%' : '—')}
      <div class="grad-stats"><div class="grad-earned" id="gradEarned">${esc(plan.required ? tx('grades.gradEarnedOf', { earned: plan.earned, required: plan.required }) : String(plan.earned || 0))}</div>
      <div class="grad-remain" id="gradRemain">${esc(remainTxt)}</div>
      <p class="grad-hint">${esc(tx('grades.gradEditHint'))}</p></div></div>
    ${catRows ? `<div class="grad-cats">${catRows}</div>` : ''}
    ${catNote}
    ${tracks ? `<div class="grad-tracks" role="group" aria-label="${esc(tx('grades.gradRequired'))}">${tracks}</div>` : ''}
    <p class="grad-note">${esc(tx('grades.gradNote'))}</p>
    ${!(P.earned || P.courseCredits) ? `<p class="grad-note">${esc(tx('grades.gradNoData'))}</p>` : ''}
    <details class="grad-plan" id="gradPlan"${S.gradPlanOpen ? ' open' : ''}>
      <summary>
        <span class="grad-plan-tx"><b>${esc(tx('grades.gradPlanTitle'))}</b><small>${esc(tx('grades.gradPlanLead'))}</small></span>
        <span class="grad-caret">${ico('caret-down', 20)}</span>
      </summary>
      <div class="grad-plan-body">
        <div class="grad-fields">
          <label class="fld"><span>${esc(tx('grades.gradRequired'))}</span><input id="gradRequired" data-grad="required" type="number" min="1" max="400" inputmode="decimal" value="${prefs.required || ''}"></label>
          <label class="fld"><span>${esc(tx('grades.gradPlanned'))}</span><input id="gradPlanned" data-grad="planned" type="number" min="0" max="30" inputmode="decimal" value="${prefs.planned ?? ''}"></label>
          <label class="fld"><span>${esc(tx('grades.gradPace'))}</span><input id="gradPace" data-grad="pace" type="number" min="0" max="30" inputmode="decimal" value="${prefs.pace || ''}"></label>
        </div>
        <p class="grad-out" id="gradOut">${esc(gradPlanText(plan))}</p>
        ${showGeneralNote ? `<p class="grad-note">${esc(tx('grades.gradNoteCats'))}</p>` : ''}
        <p class="grad-note">${esc(tx('grades.gradAlso'))}</p>
      </div>
    </details>
  </section>`;
}

const VIEWS = {
  home() {
    const d = D(); const name = studentName(tx('app.student'));
    const nx = d.next; const wk = weekOfTerm();
    const dateStr = tdate(new Date(), { timeZone: 'Asia/Seoul', weekday: 'short', day: 'numeric', month: 'short' });
    const due7 = d.dl.filter(x => x.l.ms > 0 && x.l.ms < 7 * 864e5);
    const P = d.perf;
    const spin = (S.loading || (S.refresh && S.refresh.busy)) ? ' spinning' : '';
    let nextCard = '';
    if (S.loading && !S.data && !S.err) nextCard = `<div class="next"><div class="sk" style="height:56px;flex:1;background-color:color-mix(in srgb,var(--color-on-brand) 14%,transparent)"></div></div>`;
    else if (nx) {
      const cd = nx.live ? Math.max(0, nx.e - d.now.mins) : nx.inMin;
      const soon = !nx.live && cd < 120;
      const label = nx.live ? tx('home.inClassNow') : tx('home.nextClassLabel');
      const when = soon ? tx('home.inMin', { n: Math.max(1, Math.round(cd)) }) : '';
      const whenMeta = nx.live || soon ? '' : (nx.off === 0 ? tx('common.today') : (tx('dow.' + nx.dk) || dowShort(nx.dk)));
      nextCard = `<button class="next" data-cls="${esc(nx.id)}" style="width:calc(100% - 40px);text-align:left;color:var(--color-on-brand)"><div class="l"><div class="k"><span class="next-label">${esc(label)}${when ? `<span class="next-when"> · ${esc(when)}</span>` : ''}</span>${nx.room ? `<span class="room">${esc(roomText(nx.room))}</span>` : ''}</div><div class="n">${esc(nx.name)}</div><div class="m">${fmtMin(nx.s)} – ${fmtMin(nx.e)}${whenMeta ? ' · ' + esc(whenMeta) : ''}${nx.professor ? ' · ' + esc(nx.professor) : ''}</div></div></button>`;
    }
    const night = resolvedTheme() === 'dark';
    const themeBtn = `<button class="iconbtn" data-act="themetoggle" aria-label="${esc(night ? tx('home.themeToDay') : tx('home.themeToNight'))}" aria-pressed="${night ? 'true' : 'false'}">${night ? ico('moon', 20) : ico('sun', 20)}</button>`;
    const nameLen = [...String(name)].length;
    const nameCls = nameLen >= 16 ? ' xlong' : nameLen >= 10 ? ' long' : '';
    const hero = `<header class="home-hero"><span class="blob b1"></span><span class="blob b2"></span>
      <div class="hero-acts">${themeBtn}<button class="iconbtn${spin}" data-act="refreshdata" aria-label="${esc(tx('home.refreshAria'))}">${I.refresh}</button></div>
      <div class="hero-in"><div class="col g1"><span class="kicker">${esc(greet())}</span><h1 class="hero-name${nameCls}">${esc(name)}</h1><p class="sub"><span class="hero-date">${esc(dateStr)}</span> · <span class="hero-week">${esc(tx('home.weekOf', { week: wk.week, total: wk.total }))}</span></p></div>${HOME_ILLO}</div>${nextCard}</header>`;
    const gpa = P.gpa != null ? P.gpa.toFixed(2) : (P.avg != null ? pct(P.avg) : '—');
    const att = pct(P.attAvg);
    const stats = `<div class="statrow">
      <button class="statc" data-go="perf"><span class="sm">${esc(tx('home.gpa'))}</span><span class="h3 gpa">${esc(gpa)}</span></button>
      <button class="statc" data-go="more:attendance"><span class="sm">${esc(tx('home.attendance'))}</span><span class="h3 att">${esc(att === '—' ? '—' : att)}</span></button>
      <button class="statc" data-go="more:assignments"><span class="sm">${esc(tx('home.dueThisWeek'))}</span><span class="h3 due">${due7.length}</span></button>
    </div>`;
    const upcoming = d.dl.filter(x => x.l.ms > -864e5).slice(0, 3);
    const dueCard = `<div class="card tight home-due"><div class="card-h"><span class="title">${esc(tx('home.dueSoon'))}</span><button class="link" data-go="more:assignments">${esc(tx('home.seeAll'))}</button></div>
      ${S.loading && !S.data && !S.err ? `<div class="wrap" style="padding:8px 16px 16px">${skel(2, 56)}</div>` : upcoming.length ? upcoming.map(it => { const [tint, badge] = dueBadge(it); const course = it.course || tabLabel(it.tab) || ''; return `<button class="lrow" ${it.type === 'assignment' ? 'data-asg' : 'data-id'}="${esc(it.tab)}::${esc(it.id)}">${tileIcon('doc', tint)}<div class="main"><div class="t">${esc(it.title)}</div><div class="s due-line">${course ? `<span class="due-course">${esc(course)}</span>` : ''}<span class="due-when">${course ? '· ' : ''}${esc(fmtDue(it.l.d))}</span></div></div><span class="badge ${tint}">${esc(badge)}</span></button>`; }).join('') : `<div class="empty-card"><div class="h3">${esc(tx('home.nothingDue'))}</div><p>${esc(tx('home.nothingDueHint'))}</p></div>`}</div>`;
    const nn = notices().filter(isNew).slice(0, 3);
    const allN = nn.length ? nn : notices().slice(0, 3);
    const newCard = `<div class="card tight"><div class="card-h"><span class="title">${esc(tx('home.newForYou'))}</span>${nn.length ? `<span class="badge tint-brand">${esc(tx('home.nNew', { n: nn.length }))}</span>` : `<button class="link" data-go="updates">${esc(tx('home.seeAll'))}</button>`}</div>
      ${S.loading && !S.data && !S.err ? `<div class="wrap" style="padding:8px 16px 16px">${skel(2, 56)}</div>` : allN.length ? allN.map(it => `<button class="lrow" data-id="${esc(it.tab)}::${esc(it.id)}">${tileIcon('bell', 'tint-info')}<div class="main"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || tabLabel(it.tab), isTranslated(it) ? tx('home.translated') : '', shortDate(it.date)].filter(Boolean).join(' · '))}</div></div><span class="chev">${ICO.chev}</span></button>`).join('') : `<div class="empty-card"><p>${esc(tx('home.noticesLand'))}</p></div>`}</div>`;
    return hero + `<div class="stack home-top">${syncInlineHtml()}${syncProgressHtml()}${dueCard}</div>` + stats + `<div class="stack tab-clear home-stack">${banners()}${whatsNewStrip()}${newCard}<button class="btn ghost full" data-act="refreshdata" style="color:var(--color-brand-text)">${esc(tx('home.refresh'))}</button></div>`;
  },

  timetable() {
    const d = D(); if (!S.seg.tt) S.seg.tt = 'day'; const mode = S.seg.tt || 'day';
    const days = ['mon', 'tue', 'wed', 'thu', 'fri'].concat(d.tt.some(c => c.dk === 'sat') ? ['sat'] : []).concat(d.tt.some(c => c.dk === 'sun') ? ['sun'] : []);
    if (!S.ttDay) S.ttDay = days.includes(d.now.day) ? d.now.day : days[0];
    const credits = d.perf.rows.reduce((a, r) => a + (r.credits || 0), 0);
    const h = pageHead({ title: tx('timetable.title'), sub: tx('timetable.coursesWeek', { courses: d.C.list.length ? new Set(d.tt.map(c => L.norm(c.name))).size : 0, sessions: d.tt.length }) + (credits ? tx('timetable.creditsSuffix', { n: credits }) : ''), extra: `<div style="margin-top:12px">${seg('tt', [['day', tx('timetable.day')], ['week', tx('timetable.week')]], 'seg-tt')}</div>` });
    if (S.loading && !S.data && !S.err) return h + `<div class="stack tab-clear">${skel(1, 420)}</div>`;
    if (!d.tt.length) return h + `<div class="stack tab-clear"><div class="card empty-card"><div class="h3">${esc(tx('timetable.noYet'))}</div><p>${esc(tx('timetable.noYetHint'))}</p><button class="btn btn-primary" data-act="refreshdata">${esc(tx('home.refresh'))}</button></div></div>`;
    if (mode === 'day') {
      const list = d.tt.filter(c => c.dk === S.ttDay).slice().sort((a, b) => (a.s ?? 0) - (b.s ?? 0)); const nx = d.next;
      const nowK = monthLong(kstParts(new Date()).m);
      const head = pageHead({ title: nowK, sub: weekOfTerm().label === 'Fall' ? tx('timetable.fallTerm') : tx('timetable.springTerm'), extra: `<div class="daystrip" style="margin-top:12px">${days.map(k => { const dt = /* label is weekday name; number from today offset */ ''; return `<button data-day="${k}" class="${k === S.ttDay ? 'on' : ''}"><span>${esc(dowShort(k))}</span><b>${dayNum(k)}</b></button>`; }).join('')}</div><div style="margin-top:12px">${seg('tt', [['day', tx('timetable.day')], ['week', tx('timetable.week')]], 'seg-tt')}</div>` });
      let rows = '';
      for (let i = 0; i < list.length; i++) {
        const c = list[i], next = list[i + 1];
        const live = nx && nx.live && nx.id === c.id;
        rows += `<button class="tt-row" data-cls="${esc(c.id)}" style="width:100%;background:none;padding:0;margin-top:10px"><div class="tt-time"><b>${fmtMin(c.s) || esc(c.start || '')}</b><span>${fmtMin(c.e) || esc(c.end || '')}</span></div><div class="tt-card${live ? ' now' : ''}" style="--c:${d.C.color(c.name)}"><div class="row-x between"><span class="nm">${esc(c.name)}</span>${live ? '<span class="badge tint-mint">' + esc(tx('timetable.now')) + '</span>' : ''}</div><span class="md">${esc([c.room && roomText(c.room), c.professor].filter(Boolean).join(' · ') || tx('common.roomTba'))}</span></div></button>`;
        if (next && c.e != null && next.s != null && next.s - c.e >= 60) {
          const gap = next.s - c.e; const hh = Math.floor(gap / 60), mm = gap % 60;
          rows += `<div class="lunch">${esc(tx('timetable.break', { dur: (hh ? hh + ' h ' : '') + (mm ? mm + ' min' : '') }))}</div>`;
        }
      }
      const empty = `<div class="card empty-card"><div class="h3">${esc(tx('timetable.freeDay'))}</div><p>${esc(tx('timetable.noClassesOn', { day: dowShort(S.ttDay) }))}</p></div>`;
      return head + `<div class="stack tab-clear">${S.loading && !S.data && !S.err ? skel(4, 80) : (list.length ? rows : empty)}</div>`;
    }
    const st = Math.floor(Math.min(...d.tt.map(c => c.s ?? 540)) / 60), en = Math.ceil(Math.max(...d.tt.map(c => c.e ?? (c.s ?? 540) + 75)) / 60);
    const PX = 52, H = (en - st) * PX + 8, y = m => (m / 60 - st) * PX + 8;
    const hrs = Array.from({ length: en - st + 1 }, (_, i) => st + i);
    let html = `<div class="glass grid in" style="--cols:${days.length}"><div class="hd"></div>${days.map(k => `<div class="hd ${k === d.now.day ? 'today' : ''}">${esc(dowShort(k))}</div>`).join('')}`;
    html += `<div class="hrs" style="height:${H + 12}px">${hrs.map(hh => `<span style="top:${(hh - st) * PX + 8}px">${hh}</span>`).join('')}</div>`;
    html += days.map(k => `<div class="col ${k === d.now.day ? 'today' : ''}" style="height:${H + 12}px">${hrs.map(hh => `<div class="hl" style="top:${(hh - st) * PX + 8}px"></div>`).join('')}${d.tt.filter(c => c.dk === k).map((c, i) => { const s = c.s ?? 540, e = c.e ?? s + 75; return `<button class="blk in" data-cls="${esc(c.id)}" style="--c:${d.C.color(c.name)};top:${y(s) + 1}px;height:${Math.max(28, y(e) - y(s) - 2)}px;animation-delay:${i * 50}ms"><span>${esc(shortCourse(c.name))}</span>${y(e) - y(s) > 54 ? `<small>${esc(c.room ? roomText(c.room) : '')}</small>` : ''}</button>`; }).join('')}</div>`).join('');
    const nm = d.now.mins; const ti = days.indexOf(d.now.day);
    if (ti >= 0 && nm >= st * 60 && nm <= en * 60) html += `<div class="nowline" style="top:${38 + y(nm)}px"></div>`;
    html += '</div>';
    const legend = `<div class="chips" style="margin-top:12px">${d.C.list.filter(c => d.tt.some(t => L.norm(t.name) === c.k || d.C.find(t.name) === c)).map(c => `<span class="mini" style="display:inline-flex;align-items:center;gap:6px"><i style="width:8px;height:8px;border-radius:50%;background:${c.color}"></i>${esc(c.name)}</span>`).join('')}</div>`;
    return h + `<div class="wrap tab-clear"><section class="sec">${html}${legend}</section></div>`;
  },

  perf() {
    const P = D().perf;
    const termYear = kstParts(new Date()).y; const term = P.term ? P.term.replace('-', ' · ') : tx(weekOfTerm().label === 'Fall' ? 'grades.fallYear' : 'grades.springYear', { year: termYear });
    const gpa = P.gpa != null ? P.gpa.toFixed(2) : '—';
    const credits = P.rows.reduce((a, r) => a + (r.credits || 0), 0) || P.earned || 0;
    const head = pageHead({ title: tx('grades.title'), sub: term });
    if (S.loading && !S.data && !S.err) return head + `<div class="stack tab-clear">${skel(3, 150)}</div>`;
    const hasHist = !!(P.earned || (P.transcript && P.transcript.length) || (P.gpaHist && P.gpaHist.length));
    if (!P.rows.length && !hasHist) return head + `<div class="stack stack-grades tab-clear"><div class="card empty-card"><div class="h3">${esc(tx('grades.noYet'))}</div><p>${esc(tx('grades.noYetHint'))}</p><button class="btn full" data-act="refreshdata">${esc(tx('home.refresh'))}</button></div>${gradCard(P)}</div>`;
    if (!P.rows.length) return head + `<div class="stack stack-grades tab-clear">${gradCard(P)}${history(P)}</div>`;
    const termsSeen = [...new Set((P.gpaHist || []).map(x => x.term).filter(Boolean))];
    const prev = P.gpaHist && P.gpaHist.length >= 2 ? P.gpaHist.at(-2) : null;
    const curH = P.gpaHist && P.gpaHist.length ? P.gpaHist.at(-1) : null;
    const showDelta = !!(curH && prev && termsSeen.length >= 2 && prev.term !== curH.term && Number.isFinite(curH.gpa) && Number.isFinite(prev.gpa)
      && !(P.cumGpa != null && P.gpa != null && Math.abs(P.cumGpa - P.gpa) < 0.001 && termsSeen.length < 2));
    const dlt = showDelta ? (curH.gpa - prev.gpa) : 0;
    const deltaHtml = showDelta ? `<span class="gpa-delta ${dlt >= 0 ? 'up' : 'down'}">${dlt >= 0 ? ico('trend-up', 16) : ico('trend-down', 16)} ${Math.abs(dlt).toFixed(2)}</span>` : '';
    const hero = `<div class="gpa-hero"><span class="kicker">${esc(tx('grades.semesterGpa'))}</span><div class="gpa-line"><div class="gpa-num"><span class="big">${esc(gpa)}</span>${P.gpa != null ? '<small>/ 4.5</small>' : ''}</div>${deltaHtml}</div><div class="meta"><span>${esc(tx('grades.credits', { n: credits }))}</span>${P.cumGpa != null ? `<span>${esc(tx('grades.cumulative'))} ${P.cumGpa.toFixed(2)}</span>` : ''}<span>${esc(tx('grades.coursesCount', { n: P.rows.length }))}</span></div></div>`;
    const letter = r => {
      if (r.total && r.total.label) return r.total.label;
      if (r.pct != null) return String(Math.round(r.pct));
      if (r.attPct != null) return tx('grades.attendance', { pct: Math.round(r.attPct) });
      return tx('grades.notGraded');
    };
    const letterCls = r => (r.total && r.total.label) || r.pct != null ? 'h3' : 'grade-empty';
    const tintFor = r => { const p = r.pct; if (p == null) return 'tint-brand'; if (p >= 90) return 'tint-success'; if (p >= 80) return 'tint-info'; if (p >= 70) return 'tint-warning'; return 'tint-danger'; };
    const rows = P.rows.slice().sort(sorter(S.sort));
    const list = `<div class="card tight"><div class="card-h"><span class="title">${esc(tx('grades.coursesTitle'))}</span><span class="sm">${esc(tx('grades.updated', { when: ago((S.data && S.data.state.privateSync || {}).lastSynced) }))}</span></div>
      ${rows.map(r => `<button class="lrow" data-course="${esc(r.key)}">${tileIcon('grades', tintFor(r))}<div class="main"><div class="t">${esc(r.name)}</div><div class="s">${esc([r.credits ? tx('grades.cr', { n: r.credits }) : '', r.total && r.total.raw ? r.total.raw : (r.pct != null ? Math.round(r.pct) + '/100' : '')].filter(Boolean).join(' · ') || tx('grades.course'))}</div></div><span class="${letterCls(r)}" style="color:var(--color-brand-text);font-size:${letter(r) === tx('grades.notGraded') ? '11px' : ''};max-width:7.5rem;text-align:right">${esc(letter(r))}</span></button>`).join('')}</div>`;
    const flags = [];
    if (P.best) flags.push(`<button class="flag g" data-course="${esc(P.best.key)}"><span class="fi">${ico('trend-up', 18)}</span><span class="ft">${esc(tx('grades.bestRow', { name: P.best.name, score: Math.round(P.best.pct) }))}</span></button>`);
    if (P.weakest && P.weakest !== P.best) flags.push(`<button class="flag b" data-course="${esc(P.weakest.key)}"><span class="fi">${ico('trend-down', 18)}</span><span class="ft">${esc(tx('grades.weakestRow', { name: P.weakest.name, score: Math.round(P.weakest.pct) }))}</span></button>`);
    P.atRisk.forEach(r => flags.push(`<button class="flag r" data-course="${esc(r.key)}"><span class="fi">${ico('warning', 18)}</span><span class="ft">${esc(r.name)} · ${esc((r.risk || []).map(riskText).join(', '))}</span></button>`));
    return head + `<div class="stack stack-grades tab-clear">${hero}${gradCard(P)}${flags.length ? `<div class="flags">${flags.join('')}</div>` : ''}${dataSrc('portal')}${list}${history(P)}</div>`;
  },

  updates() {
    const t = S.seg.up || 'all'; const a = all();
    const src = { all: notices(), eclass: a.eclass.filter(i => i.type !== 'timetable'), portal: a.portal.filter(i => !['timetable'].includes(i.type)), campus: [...a.news, ...a.scholar, ...a.jobs], news: a.news, scholar: a.scholar, jobs: a.jobs }[t] || [];
    const q = S.q.toLowerCase(); const items = src.filter(it => !q || (it.title + ' ' + (it.course || '') + ' ' + (it.label || '')).toLowerCase().includes(q));
    const newN = notices().filter(isNew).length;
    const ec = (S.data && S.data.eclass) || {};
    const head = pageHead({ title: tx('updates.title'), sub: tx('updates.noticesLead'), extra: `<div class="chips-row" style="margin-top:12px" data-seg="up">${[['all', tx('updates.all')], ['portal', tx('updates.portal')], ['eclass', tx('updates.eclass')], ['campus', tx('updates.campus')]].map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div><label class="search" style="margin-top:12px">${I.search}<input id="q" type="search" placeholder="${esc(tx('updates.searchPlaceholder'))}" value="${esc(S.q)}" aria-label="${esc(tx('common.search'))}"></label>` });
    let body;
    if (t === 'eclass' && S.data && ec.connected === false) {
      body = `<div class="card empty-card"><div class="h3">${esc(tx('updates.eclassOff'))}</div><p>${esc(tx('updates.eclassOffHint'))}</p><button class="btn full" data-act="eclassconnect">${esc(tx('home.connectEclass'))}</button></div>`;
    } else if (S.loading && !S.data && !S.err) body = skel(6);
    else if (!items.length) body = `<div class="card empty-card"><div class="h3">${q ? esc(tx('updates.noMatches')) : esc(tx('updates.nothingYet'))}</div><p>${q ? esc(tx('updates.tryWord')) : esc(tx('updates.appearAuto'))}</p></div>`;
    else body = `<div class="card tight upd-list">${items.slice(0, 80).map(it => `<button class="lrow" data-id="${esc(it.tab)}::${esc(it.id)}">${tileIcon('bell', isNew(it) ? 'tint-brand' : 'tint-info')}<div class="main"><div class="t">${esc(it.title)}</div><div class="s">${esc([it.course || it.label || tabLabel(it.tab), isTranslated(it) ? tx('updates.translated') : '', shortDate(it.date)].filter(Boolean).join(' · '))}</div></div>${isNew(it) ? '<span class="badge tint-brand">' + esc(tx('updates.new')) + '</span>' : `<span class="chev">${ICO.chev}</span>`}</button>`).join('')}</div>`;
    return head + `<div class="stack tab-clear">${newN && t === 'all' && !q ? `<div class="sm" style="padding:0 4px">${esc(tx('updates.newIn48', { n: newN }))}</div>` : ''}${dataSrc(t === 'portal' ? 'portal' : t === 'eclass' ? 'eclass' : 'both')}${body}</div>`;
  },

  more() {
    if (S.sub === 'ai') S.sub = null;
    if (S.sub && SUBS[S.sub]) return SUBS[S.sub]();
    if (S.sub && SUBS_EXTRA[S.sub]) return SUBS_EXTRA[S.sub]();
    const d = D(); const s = syncState();
    const a = asgs(); const todo = a.filter(x => x.todo).length;
    const ec = (S.data && S.data.eclass) || {};
    const connected = !!ec.connected;
    const row = (go, icon, tint, title, sub, right = '') => `<button class="lrow" ${go.startsWith('act:') ? `data-act="${go.slice(4)}"` : go.includes(':') ? `data-go="${go}"` : `data-sub="${go}"`}>${tileIcon(icon, tint)}<div class="main"><div class="t">${title}</div><div class="s">${sub}</div></div>${right || `<span class="chev">${ICO.chev}</span>`}</button>`;
    const head = pageHead({ title: tx('more.title'), sub: tx('more.sub') });
    return head + banners() + `<div class="stack tab-clear">
      <div class="card tight more-list">
        ${row('act:eclassconnect', 'link', connected ? 'tint-success' : 'tint-warning', connected ? tx('more.reconnect') : tx('home.connectEclass'), connected ? tx('more.reconnectHint') : tx('more.connectOnceHint'), connected ? '<span class="badge tint-success">' + esc(tx('common.on')) + '</span>' : '<span class="badge tint-warning">' + esc(tx('common.off')) + '</span>')}
        ${row('act:refreshdata', 'refresh', 'tint-brand', tx('more.refresh'), (s.steps && S.userSync) ? s.txt : tx('sync.lastUpdated', { when: ago(((S.data && S.data.state.privateSync) || {}).lastSynced) }))}
      </div>
      <div class="card tight more-list">
        ${row('assignments', 'doc', 'tint-brand', tx('more.assignments'), a.length ? tx('more.todoOverdue', { todo, over: a.filter(x => x.over).length }) : tx('more.fromEclass'))}
        ${row('materials', 'book', 'tint-info', tx('materials.title'), tx('materials.moreHint'))}
        ${row('attendance', 'user', 'tint-mint', tx('more.attendance'), tx('more.overall', { pct: pct(d.perf.attAvg) }))}
        ${row('calendar', 'cal', 'tint-info', tx('more.calendar'), tx('more.monthView'))}
        ${row('deadlines', 'book', 'tint-warning', tx('more.deadlines'), tx('more.openCount', { n: d.dl.filter(x => x.l.ms > 0).length }))}
      </div>
      <div class="card tight more-list">
        ${row('account', 'user', 'tint-info', tx('more.account'), tx('more.accountHint'))}
        ${row('settings', 'gear', 'tint-warning', tx('more.settings'), (S.data && S.data.state.paused) ? tx('more.alertsPaused') : tx('more.alertsOn'))}
        ${row('contacts', 'mail', 'tint-danger', tx('more.contacts'), tx('more.professors'))}
        ${row('about', 'flag', 'tint-brand', tx('more.about'), tx('more.aboutHint'))}
      </div>
      <p class="unoff">${esc(unofficial())}</p>
    </div>`;
  },

};
function history(P) {
  if (!P.gpaHist || !P.gpaHist.length) return '';
  const mx = 4.5, bars = P.gpaHist.map((g, i) => `<div class="gb"><b>${g.gpa.toFixed(2)}</b><i style="height:${Math.max(8, g.gpa / mx * 100)}%;animation-delay:${i * 60}ms"></i><small>${esc(g.term.replace(/^20/, "'"))}</small></div>`).join('');
  const byT = {}; (P.transcript || []).forEach(t => (byT[t.term] = byT[t.term] || []).push(t));
  const terms = Object.keys(byT).sort().reverse();
  return `<section class="sec">${secH(tx('grades.gpaHistory'), null)}<div class="glass pad in"><div class="gbars">${bars}</div><div class="gfoot"><span>${esc(tx('grades.cumulative'))} <b>${P.cumGpa != null ? P.cumGpa.toFixed(2) : '—'}</b> / 4.5</span><span>${esc(tx('grades.credits', { n: P.earned || 0 }))}</span></div></div></section>
  ${terms.length ? `<section class="sec">${secH(tx('grades.transcript'), P.transcript.length)}<div class="gap8">${terms.map((t, i) => `<details class="glass tr in" ${i === 0 ? 'open' : ''}><summary><b>${esc(tx('grades.termLabel', { year: t.split('-')[0], name: t.split('-').slice(1).join('-') }))}</b><span>${esc(tx('grades.termCourses', { n: byT[t].length }))}${(P.gpaHist.find(g => g.term === t) || {}).gpa ? ' · ' + esc(tx('grades.termGpa', { gpa: P.gpaHist.find(g => g.term === t).gpa.toFixed(2) })) : ''}</span></summary><div class="rows">${byT[t].map(c => `<div class="row"><div class="bd"><div class="t">${esc(c.title)}</div><div class="s">${c.credits ? tx('grades.credits', { n: c.credits }) : ''}</div></div><div class="grade g-${(c.sc && c.sc.gp != null ? (c.sc.gp >= 4 ? 'a' : c.sc.gp >= 3 ? 'b' : 'c') : 'p')}">${esc(c.score)}</div></div>`).join('')}</div></details>`).join('')}</div></section>` : ''}`;
}
const sorter = k => ({ name: (a, b) => a.name.localeCompare(b.name), score: (a, b) => (b.pct ?? -1) - (a.pct ?? -1), att: (a, b) => (a.attPct ?? 101) - (b.attPct ?? 101), missing: (a, b) => b.missing.length - a.missing.length, done: (a, b) => (b.done / (b.asg.length || 1)) - (a.done / (a.asg.length || 1)) }[k] || ((a, b) => 0));

function calendar(events) {
  const now = new Date(Date.now() + 9 * 36e5); if (!S.calMonth) S.calMonth = now.toISOString().slice(0, 7);
  const [Y, M] = S.calMonth.split('-').map(Number); const first = new Date(Date.UTC(Y, M - 1, 1)); const startDow = (first.getUTCDay() + 6) % 7; const days = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  const today = now.toISOString().slice(0, 10); const sel = S.calSel || today;
  const by = {}; events.forEach(e => (by[e.date] = by[e.date] || []).push(e));
  let cells = ''; for (let i = 0; i < startDow; i++) cells += '<span></span>';
  for (let dd = 1; dd <= days; dd++) { const ds = `${Y}-${String(M).padStart(2, '0')}-${String(dd).padStart(2, '0')}`; const ev = by[ds] || []; cells += `<button data-cal="${ds}" class="${ds === today ? 'td' : ''} ${ds === sel ? 'sel' : ''}">${dd}<span class="ds">${ev.slice(0, 3).map(e => `<i style="background:${e.color}"></i>`).join('')}</span></button>`; }
  const label = monthYearLabel(Y, M);
  const dows = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(k => tx('dow.' + k + 'Narrow') || k[0]);
  return { html: `<div class="glass pad in"><div class="calh"><button data-calm="-1" aria-label="${esc(tx('cal.prevMonth'))}">${I.l}</button><b>${esc(label)}</b><button data-calm="1" aria-label="${esc(tx('cal.nextMonth'))}">${I.r}</button></div><div class="cal">${dows.map(w => `<span class="w">${esc(w)}</span>`).join('')}${cells}</div></div>`, sel, list: by[sel] || [] };
}
const kdate = d => new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10);
const subHero = (t, sub, art) => pageHead({ title: t, sub, back: 'More' }); // back label is retargeted in pageHead via tx in navback; title is already translated by callers when possible.
let SUBS_EXTRA = {};

// ---------- course materials ----------
const matSeenKey = c => 'ks_mat_seen_' + c;
function matSeenAt(c) { try { return Date.parse(localStorage.getItem(matSeenKey(c)) || '') || 0; } catch { return 0; } }
function matMarkSeen(c) { try { localStorage.setItem(matSeenKey(c), new Date().toISOString()); } catch {} }
function fmtSize(n) { n = Number(n) || 0; if (!n) return ''; if (n >= 1048576) { const v = n / 1048576; return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' MB'; } if (n >= 1024) return Math.round(n / 1024) + ' KB'; return n + ' B'; }
function matErrBox(title, msg, act) {
  return `<div class="card empty-card" style="margin:12px 16px"><div class="h3">${esc(title)}</div><p>${esc(msg || tx('common.error'))}</p><button class="btn full" data-act="${esc(act)}">${esc(tx('common.retry'))}</button></div>`;
}
function matItemRow(it, courseId, seen) {
  const meta = [tx('materials.kind.' + it.kind), fmtSize(it.size), it.updated ? shortDate(it.updated) : '', it.due ? tx('materials.due', { when: shortDate(it.due) }) : ''].filter(Boolean).join(' · ');    const note = it.kind === 'lecture' ? `<div class="s">${esc(tx('materials.attendanceNote'))}</div>` : '';
  const isNew = it.kind === 'file' && it.updated && Date.parse(it.updated) > (seen || 0);
  // Canvas files and Weekly Learning documents download directly; the e-class viewer stays a secondary action.
  const viewBtn = it.viewUrl ? `<button class="btn ghost" style="padding:8px 12px" data-open="${esc(it.viewUrl)}">${esc(tx('materials.viewEclass'))}</button>` : '';
  const actions = it.canDownload
    ? `<div style="display:flex;gap:6px">${viewBtn}<button class="btn ghost" style="padding:8px 12px" data-matopen="${esc(courseId + '::' + it.id)}">${esc(tx('materials.open'))}</button><button class="btn" style="padding:8px 12px" data-matsend="${esc(courseId + '::' + it.id)}">${esc(tx('materials.send'))}</button></div>`
    : it.openUrl ? `<button class="btn ghost" style="padding:8px 12px" data-open="${esc(it.openUrl)}">${esc(tx(it.kind === 'file' ? 'materials.open' : 'materials.openEclass'))}</button>` : '';
  return `<div class="row"><div class="ic">${it.ext === 'zip' ? I.clip : I.doc}</div><div class="bd"><div class="t">${esc(it.name)}${isNew ? ' <span class="badge tint-brand">' + esc(tx('common.new')) + '</span>' : ''}</div><div class="s">${esc(meta)}</div>${note}</div><div style="flex:none">${actions}</div></div>`;
}
async function loadMatCourses(force) {
  S.mat = S.mat || {};
  if (S.mat.courses && !force) return;
  S.mat.loading = 1; S.mat.err = null; render();
  try { const r = await api('/private/materials'); S.mat.courses = r.courses || []; S.mat.reconnect = false; }
  catch (e) { S.mat.courses = null; S.mat.err = e.why || e.message; S.mat.reconnect = !!(e.body && e.body.reconnect); }
  finally { S.mat.loading = 0; render(); }
}
async function loadMatCourse(course, force) {
  S.mat = S.mat || {}; S.mat.sel = String(course); S.mat.oneLoading = 1; S.mat.oneErr = null; render();
  try {
    const r = await api('/private/materials?course=' + encodeURIComponent(course) + (force ? '&refresh=1' : ''));
    S.mat.data = r; S.mat.got = Date.now(); S.mat.oneErr = null; S.mat.reconnect = false;
    S.mat.seen = matSeenAt(course); matMarkSeen(course);
  } catch (e) { S.mat.data = null; S.mat.oneErr = e.why || e.message; S.mat.reconnect = !!(e.body && e.body.reconnect); }
  finally { S.mat.oneLoading = 0; render(); }
}
function matOpenCourse(course) { S.mat = S.mat || {}; S.mat.sel = String(course); S.mat.data = null; loadMatCourse(course, false); }
async function matByName(name) {
  if (!S.mat || !S.mat.courses) await loadMatCourses(false);
  const list = (S.mat && S.mat.courses) || []; const n = L.norm(name);
  const hit = list.find(c => L.norm(c.name) === n) || list.find(c => n && L.norm(c.name).includes(n));
  if (hit) { S.view = 'more'; S.sub = 'materials'; matOpenCourse(hit.id); }
  else { hap('warning'); toast(tx('materials.notFoundCourse')); }
}
async function matOpenFile(course, id) {
  if (S.mat && S.mat.got && Date.now() - S.mat.got > 4 * 60e3) await loadMatCourse(course, false); // download links are signed for 5 min
  const it = (((S.mat && S.mat.data && S.mat.data.weeks) || []).flatMap(w => w.items)).find(x => String(x.id) === String(id));
  if (!it || !it.openUrl) { toast(tx('materials.notFound')); return; }
  hap('medium');
  if (tg && typeof tg.downloadFile === 'function') { try { tg.downloadFile({ url: it.openUrl, file_name: it.name }); return; } catch {} }
  if (tg && tg.openLink) { try { tg.openLink(it.openUrl); return; } catch {} }
  open(it.openUrl, '_blank', 'noopener');
}
async function matSend(course, id, btn) {
  hap('medium'); if (btn) { btn.disabled = true; btn.textContent = tx('materials.sending'); }
  try { await api('/private/file/send', { course, id }); hap('ok'); toast(tx('materials.sent')); }
  catch (e) { hap('error'); const w = (e.body && e.body.error) || ''; toast(w === 'too_large' ? tx('materials.tooLarge') : w === 'rate_limited' ? tx('materials.rateLimited') : w === 'reconnect' || w === 'expired' || w === 'no_session' ? tx('materials.connect') : tx('materials.sendFailed')); }
  finally { if (btn) { btn.disabled = false; btn.textContent = tx('materials.send'); } }
}

const SUBS = {
  materials() {
    S.mat = S.mat || {}; const m = S.mat;
    const head = subHero(tx('materials.title'), tx('materials.sub'), 'icon_eclass_256.svg');
    if (!m.sel) {
      if (!m.courses && !m.loading && !m.err) loadMatCourses(false);
      if (m.loading && !m.courses) return head + `<div class="wrap tab-clear"><section class="sec">${skel(5, 64)}</section></div>`;
      if (m.err) return head + matErrBox(tx('materials.error'), m.reconnect ? tx('materials.connect') : m.err, 'matretry');
      const list = m.courses || [];
      if (!list.length) return head + `<div class="wrap tab-clear"><section class="sec">${emptyBox(tx('materials.emptyCourses'), tx('materials.emptyCoursesHint'))}</section></div>`;
      return head + `<div class="wrap tab-clear"><section class="sec"><div class="glass rows">${list.map(c => `<button class="row" data-matcourse2="${esc(c.id)}"><div class="ic">${I.doc}</div><div class="bd"><div class="t">${esc(c.name)}</div><div class="s">${esc(tx('materials.openCourse'))}</div></div><span class="chev">${ICO.chev}</span></button>`).join('')}</div></section></div>`;
    }
    const d = m.data; const name = (d && d.course && d.course.name) || ((m.courses || []).find(c => String(c.id) === String(m.sel)) || {}).name || '';
    if (m.oneLoading && !d) return head + `<div class="wrap tab-clear"><section class="sec">${skel(7, 72)}</section></div>`;
    if (m.oneErr) return head + matErrBox(tx('materials.error'), m.reconnect ? tx('materials.connect') : m.oneErr, 'matretryone');
    if (!d) return head;
    const weeks = d.weeks || []; const total = weeks.reduce((n, w) => n + (w.items || []).length, 0);
    const src = `<p class="note" style="margin:0 4px 10px">${esc(tx('materials.updated', { when: ago(d.at) }))} · ${esc(tx('materials.source'))}</p>`;
    return head + `<div class="wrap tab-clear">
      <section class="sec"><div class="glass pad" style="display:flex;align-items:center;gap:10px"><div class="bd" style="flex:1"><b style="font-size:15px">${esc(name)}</b><div class="s" style="color:var(--color-text-3)">${esc(tx('materials.fileCount', { n: total }))}</div></div><button class="btn ghost" style="padding:8px 12px" data-act="matlist">${esc(tx('materials.allCourses'))}</button><button class="btn ghost" style="padding:8px 12px" data-act="matrefresh">${esc(tx('common.refresh'))}</button></div>${src}</section>
      ${weeks.length ? weeks.map(w => `<section class="sec">${secH(esc(w.week == null ? tx('materials.courseFiles') : w.title) + (w.current ? ' <span class="badge tint-brand">' + esc(tx('materials.currentWeek')) + '</span>' : ''), w.items.length)}<div class="glass rows">${w.items.map(it => matItemRow(it, m.sel, m.seen)).join('')}</div></section>`).join('') : `<section class="sec">${emptyBox(tx('materials.empty'), tx('materials.emptyHint'), 'empty_state_800x600.svg')}</section>`}
      ${(d.unavailable || []).length ? `<p class="note" style="margin:0 4px">${esc(tx('materials.partial'))}</p>` : ''}
    </div>`;
  },
  deadlines() {
    const d = D(); const ev = d.dl.map(x => ({ date: kdate(x.l.d), color: d.C.color(x.course), it: x }));
    const c = calendar(ev); const open = d.dl.filter(x => x.l.ms > 0);
    const dayList = c.list.map(e => e.it);
    return subHero(tx('more.deadlines'), tx('cal.openOverdue', { open: open.length, over: d.dl.filter(x => x.l.ms < 0).length }), 'icon_eclass_256.svg') + `<div class="wrap tab-clear">${dataSrc('eclass')}<section class="sec">${c.html}</section>
      <section class="sec">${secH(c.sel === kdate(new Date()) ? tx('cal.dueToday') : tx('cal.dueOn', { date: shortDate(c.sel) }), dayList.length)}${dayList.length ? `<div class="glass rows">${dayList.map(dlRow).join('')}</div>` : `<div class="glass caught"><span class="em">☕</span><div><b>${esc(tx('cal.nothingDueDay'))}</b><p>${esc(tx('cal.nothingDueDayHint'))}</p></div></div>`}</section>
      <section class="sec">${secH(tx('cal.allUpcoming'), open.length)}${open.length ? `<div class="glass rows">${open.map(dlRow).join('')}</div>` : `<div class="glass caught" data-confetti="1"><span class="em">🎉</span><div><b>${esc(tx('cal.caughtUp'))}</b><p>${esc(tx('cal.caughtUpHint'))}</p></div></div>`}</section></div>`;
  },
  calendar() {
    const d = D(); const ev = [];
    d.dl.forEach(x => ev.push({ date: kdate(x.l.d), color: d.C.color(x.course), it: x, kind: 'due' }));
    notices().filter(n => /학사|academic|calendar|수강|시험|exam|등록|휴강|holiday/i.test(n.title + ' ' + (n.label || ''))).forEach(n => { const dt = L.parseDate(n.date); if (dt) ev.push({ date: kdate(dt), color: '#4C8DFF', it: n }); });
    const c = calendar(ev);
    return subHero(tx('more.calendar'), tx('cal.sub'), 'icon_news_256.svg') + `<div class="wrap tab-clear"><section class="sec">${c.html}</section><section class="sec">${secH(c.sel === kdate(new Date()) ? tx('common.today') : shortDate(c.sel), c.list.length)}${c.list.length ? `<div class="glass rows">${c.list.map((e, i) => e.kind === 'due' ? dlRow(e.it, i) : noteRow(e.it, i)).join('')}</div>` : `<div class="glass caught"><span class="em">📅</span><div><b>${esc(tx('cal.noEvents'))}</b><p>${esc(tx('cal.noEventsHint'))}</p></div></div>`}</section></div>`;
  },
  attendance() {
    const P = D().perf; const rows = P.rows.filter(r => r.attPct != null || r.att.length);
    return subHero(tx('more.attendance'), tx('att.avgAcross', { pct: pct(P.attAvg), n: rows.length }), 'icon_portal_256.svg') + `<div class="wrap tab-clear"><section class="sec gap12">${rows.length ? rows.map((r, i) => `<button class="glass pc in" style="--c:${r.color};animation-delay:${i * 50}ms" data-course="${esc(r.key)}"><div class="h" style="align-items:center">${ring(r.attPct, 56, 6, r.color, pct(r.attPct))}<div class="nm">${esc(r.name)}<small>${esc(tx('att.records', { n: r.att.length }))}${r.attPct != null && r.attPct < 80 ? ' · ' + esc(tx('att.below80')) : ''}</small></div></div>${r.att.length ? `<div class="chips">${r.att.slice(-8).map(a => `<span class="mini ${a.v === 0 ? 'r' : ''}">${esc(a.title)} · ${esc(fmtAttStatus(a.status))}</span>`).join('')}</div>` : ''}</button>`).join('') : emptyBox(tx('att.noYet'), tx('att.noYetHint'))}</section></div>`;
  },
  sync() {
    const s = syncState(); const st = S.data ? S.data.state : {};
    const busy = ['requested', 'running'].includes(s.ps.status);
    return subHero(tx('sync.title'), tx('sync.sub'), 'icon_eclass_256.svg') + banners() + `<div class="wrap"><section class="sec"><div class="glass pad"><div class="kv"><span>${esc(tx('sync.portalEclass'))}</span><b>${esc(s.txt)}</b></div><div class="kv"><span>${esc(tx('sync.lastSynced'))}</span><b>${esc(ago(s.ps.lastSynced))}</b></div>${s.ps.message ? `<div class="kv"><span>${esc(tx('sync.note'))}</span><b>${esc(s.ps.message)}</b></div>` : ''}<div class="kv"><span>${esc(tx('sync.campusBoards'))}</span><b>${esc(ago(st.lastCheck))}</b></div><div style="display:flex;gap:8px;margin-top:16px"><button class="btn" style="flex:1" data-act="sync" ${busy ? 'disabled' : ''}>${I.sync.replace('<svg', '<svg width="18" height="18" fill="none" stroke="#fff" stroke-width="2"')}${esc(busy ? tx('sync.requested') : tx('sync.syncPortal'))}</button><button class="btn ghost" style="flex:1" data-act="refresh">${esc(tx('sync.checkBoards'))}</button></div></div></section></div>`;
  },
  settings() {
    const st = (S.data && S.data.state) || { alerts: {} };
    const sw = (on, attr) => `<span class="sw ${on ? 'on' : ''}" ${attr} role="switch" aria-checked="${on}"></span>`;
    const uni = (S.me && S.me.university) || {};
    return subHero(tx('settings.title'), tx('settings.notifications'), 'icon_settings_256.svg') + `<div class="wrap tab-clear">
      <section class="sec"><div class="glass lang-card"><div class="t" style="font:700 15px/20px var(--font-sans)">${esc(tx('settings.language'))}</div><p class="s" style="margin:0 0 8px;color:var(--color-text-2);font:500 13px/18px var(--font-sans)">${esc(tx('settings.languageHint'))}</p>${langSwitchHtml()}</div></section>
      <section class="sec"><div class="glass rows"><button class="row" data-act="changeuni"><div class="ic">${ico('cap', 20)}</div><div class="bd"><div class="t">${esc(tx('settings.university'))}</div><div class="s">${esc(uni.nameEn || tx('picker.change'))}${uni.nameKo ? ' · ' + esc(uni.nameKo) : ''}</div></div><span class="chev">${ICO.chev}</span></button></div></section>
      <section class="sec"><div class="glass rows">
      <button class="row" data-act="pause"><div class="bd"><div class="t">${esc(tx('settings.allNotifications'))}</div><div class="s">${st.paused ? esc(tx('home.paused')) : esc(tx('common.on'))}</div></div>${sw(!st.paused, '')}</button>
      ${Object.keys(LABEL).map(k => `<button class="row" data-alert="${k}"><div class="ic"><img src="/img/${ICON[k]}" alt="" decoding="async" ${imgOnErr()}></div><div class="bd"><div class="t">${esc(tabLabel(k))}</div><div class="s">${st.alerts[k] !== false ? esc(tx('more.alertsOn')) : esc(tx('settings.muted'))}</div></div>${sw(st.alerts[k] !== false, '')}</button>`).join('')}
      </div></section>
      <section class="sec"><div class="glass lang-card"><div class="t" style="font:700 15px/20px var(--font-sans)">${esc(tx('settings.theme'))}</div><p class="s" style="margin:0 0 8px;color:var(--color-text-2);font:500 13px/18px var(--font-sans)">${esc(tx('settings.themeHint'))}</p>${themeSwitchHtml()}${themePref() === 'auto' ? `<p class="s" style="margin:8px 0 0;color:var(--color-text-3);font:500 12px/16px var(--font-sans)">${esc(tx('settings.themeFollows', { theme: resolvedTheme() === 'light' ? tx('settings.themeDay') : tx('settings.themeNight') }))}</p>` : ''}</div></section>
      <section class="sec">${secH(tx('applock.title'), null)}<div class="glass rows"><button class="row" data-act="applock"><div class="ic">${ico('lock-key', 20)}</div><div class="bd"><div class="t">${esc(tx('applock.title'))}</div><div class="s">${esc(applockSubtitle())}</div></div>${sw(!!((S.me && S.me.applock && S.me.applock.enabled)), '')}</button></div><p class="note" style="margin:8px 4px 0">${esc(tx('applock.hint'))}</p></section>
      <section class="sec">${secH(tx('settings.accountSection'), null)}<div class="glass rows"><button class="row" data-act="signout"><div class="ic so">${I.user}</div><div class="bd"><div class="t" style="color:var(--red)">${esc(tx('account.signOut'))}</div><div class="s">${esc(sessInfo())}</div></div></button></div></section></div>`;
  },
  about() {
    return subHero(tx('more.about'), tx('app.name'), '/promo/avatar_640.png') + `<div class="wrap tab-clear"><section class="sec" style="display:flex;justify-content:center;padding-top:8px">${brandMark()}${illo('graduation_cap', 96)}</section><section class="sec"><div class="glass pad" style="color:var(--tx2)">${esc(tx('about.body'))}</div></section><section class="sec"><div class="glass pad" style="color:var(--tx3);font-size:12px;line-height:18px">${esc(unofficial())}<br>${esc(tx('about.builtBy', { handle: botHandle() }))}</div></section></div>`;
  },
  account() {
    if (!S.acct && !S.aLoading) { S.aLoading = 1; loadAccount().then(() => { S.aLoading = 0; render(); }); }
    const a = S.acct || {}; const ec = a.eclass || {};
    const row = (act, icon, t, s, right = '') => `<button class="row" data-act="${act}"><div class="ic">${icon}</div><div class="bd"><div class="t">${t}</div><div class="s">${s}</div></div>${right}</button>`;
    const until = ec.until ? new Date(ec.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) : '';
    return subHero(tx('account.title'), tx('account.yourControls'), 'icon_settings_256.svg') + (S.acctErr ? `<div class="banner danger in"><div class="bt2"><b>${esc(tx('home.refreshFailed'))}</b><span>${esc(S.acctErr)}</span></div><button class="btn btn-primary banner-cta" data-act="retryaccount">${esc(tx('common.retry'))}</button></div>` : '') + `<div class="wrap acct tab-clear">
      <section class="sec"><div class="glass pad in">
        <div class="kv"><span>${esc(tx('account.name'))}</span><b class="acct-name">${esc(a.name || studentName('—'))}</b></div>
        <div class="kv"><span>${esc(tx('account.studentId'))}</span><b>${esc(a.studentId || tx('account.notSignedIn'))}</b></div>
        <div class="kv"><span>${esc(tx('account.session'))}</span><b>${esc(a.sessionExp ? tx('account.sessionUntil', { when: kday(a.sessionExp) }) : sessInfo())}</b></div>
        <div class="kv"><span>${esc(tx('account.consentGiven'))}</span><b>${a.consentAt ? esc(shortDate(String(a.consentAt).slice(0, 10))) : '—'}</b></div>
      </div></section>
      <section class="sec">${secH(tx('account.signInSection'), null)}<div class="glass rows">
        ${row('forgetpw', I.user, tx('account.savedPassword'), a.savedPassword ? tx('account.savedHint') : tx('account.notSavedHint'), a.savedPassword ? '<span class="badge ok">' + esc(tx('account.saved')) + '</span>' : '<span class="badge">' + esc(tx('account.notSaved')) + '</span>')}
      </div><p class="note" style="margin:8px 4px 0">${esc(tx('account.forgetNote'))}</p></section>
      <section class="sec">${secH(tx('account.eclassSection'), null)}<div class="glass rows">
        ${row('eclassreconnect', I.alarm, ec.connected ? tx('account.eclassTitle') : tx('more.reconnect'), ec.connected ? (until ? tx('account.sessionUntilEclass', { when: until }) : tx('account.connected')) : tx('account.connectHint'), `<span class="badge ${ec.connected ? 'ok' : 'cool'}">${esc(ec.connected ? tx('common.on') : tx('common.off'))}</span>`)}
        ${ec.connected ? row('eclassdisconnect', I.warn, tx('account.disconnect'), tx('account.disconnectHint')) : ''}
      </div></section>
      <section class="sec">${secH(tx('account.privacySection'), null)}<div class="glass rows">
        <button class="row" data-sub="password"><div class="ic">${ico('lock-key', 20)}</div><div class="bd"><div class="t">${esc(tx('password.title'))}</div><div class="s">${esc(tx('password.hint'))}</div></div><span class="chev">${ICO.chev}</span></button>
        ${row('consentnotice', I.flag, tx('account.privacyNotice'), tx('account.privacyHint'))}
        ${row('unofficial', I.flag, tx('login.unofficialBadge'), unofficial())}
      </div></section>
      <section class="sec"><div class="glass rows"><button class="row" data-act="signout"><div class="ic so">${I.user}</div><div class="bd"><div class="t">${esc(tx('account.signOut'))}</div><div class="s">${esc(sessInfo())}</div></div></button></div></section>
      <section class="sec"><button class="btn danger full" data-act="deleteaccount">${esc(tx('account.delete'))}</button><p class="note" style="text-align:center;margin-top:8px">${esc(tx('account.eraseNote'))}</p></section>
    </div>`;
  },
};

// ---------- invite friends ----------
function invData() { return S.invite || (S.data && S.data.invite) || null; }
function whatsNewArt(kind) {
  const rings = '<circle cx="80" cy="50" r="42" fill="rgba(255,255,255,.18)"/><circle cx="80" cy="50" r="31" fill="none" stroke="rgba(255,255,255,.62)" stroke-width="2"/>';
  if (kind === 'lock') return `<svg viewBox="0 0 160 100" aria-hidden="true">${rings}<rect x="67" y="22" width="26" height="50" rx="6" fill="#fff"/><rect x="70" y="27" width="20" height="36" rx="2.5" fill="#0F766E"/><rect x="75" y="38" width="10" height="8" rx="1.5" fill="#fff"/><path d="M77 38v-2.2a3 3 0 0 1 6 0V38" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><circle cx="80" cy="66" r="1.4" fill="#0F766E"/></svg>`;
  if (kind === 'read') return `<svg viewBox="0 0 160 100" aria-hidden="true">${rings}<rect x="62" y="22" width="32" height="46" rx="4" fill="#fff"/><rect x="67" y="32" width="18" height="2.5" rx="1.2" fill="#5B21B6"/><rect x="67" y="38" width="15" height="2.5" rx="1.2" fill="#C4B5FD"/><rect x="67" y="44" width="16" height="2.5" rx="1.2" fill="#C4B5FD"/><rect x="67" y="50" width="12" height="2.5" rx="1.2" fill="#DDD6FE"/><circle cx="96" cy="30" r="11" fill="#F5F3FF" stroke="#5B21B6" stroke-width="1.5"/><text x="96" y="34.5" text-anchor="middle" font-size="12" font-weight="700" fill="#5B21B6" font-family="var(--font-ko),sans-serif">한</text></svg>`;
  return `<svg viewBox="0 0 160 100" aria-hidden="true">${rings}<circle cx="62" cy="46" r="8" fill="#fff"/><path d="M46 76c1.4-12 7-16 16-16s14.6 4 16 16" fill="#fff"/><circle cx="98" cy="46" r="8" fill="#fff"/><path d="M82 76c1.4-12 7-16 16-16s14.6 4 16 16" fill="#fff"/><circle cx="80" cy="26" r="9" fill="#fff"/><path d="M80 21.5v9M75.5 26h9" stroke="#BE185D" stroke-width="2.2" stroke-linecap="round"/></svg>`;
}
function whatsNewStrip() {
  const cards = [
    ['lock', tx('home.whatsLockTitle'), tx('home.whatsLockBody')],
    ['read', tx('home.whatsReadTitle'), tx('home.whatsReadBody')],
    ['invite', tx('home.whatsInviteTitle'), tx('home.whatsInviteBody')],
  ];
  const slide = (k, title, body, clone) => {
    const art = `<span class="wn-art" aria-hidden="true">${whatsNewArt(k)}</span><span class="wn-copy"><h3>${esc(title)}</h3><p>${esc(body)}</p></span>`;
    if (!clone && k === 'invite') return `<button type="button" class="wn-card invite" data-act="inviteshare">${art}</button>`;
    return `<article class="wn-card ${k}"${clone ? ' aria-hidden="true"' : ''}>${art}</article>`;
  };
  const dots = cards.map((_, i) => `<button type="button" data-wn-i="${i}" aria-label="${esc(tx('home.whatsDot', { n: i + 1 }))}"><i></i></button>`).join('');
  return `<section class="wn" data-wn aria-roledescription="carousel" aria-label="${esc(tx('home.whatsLabel'))}"><div class="wn-track">${cards.map(([k, t, b]) => slide(k, t, b, false)).join('')}${slide(cards[0][0], cards[0][1], cards[0][2], true)}</div><div class="wn-dots">${dots}</div></section>`;
}
function bindWhatsNew() {
  clearInterval(bindWhatsNew.t); clearTimeout(bindWhatsNew.snap);
  if (bindWhatsNew.rz) removeEventListener('resize', bindWhatsNew.rz);
  bindWhatsNew.t = 0; bindWhatsNew.snap = 0; bindWhatsNew.rz = null;
  const root = document.querySelector('[data-wn]');
  if (!root || !L.whatsNewStep) return;
  const track = root.querySelector('.wn-track');
  const count = Math.max(1, track.children.length - 1);
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const WN_MS = 5000;
  let index = Math.max(0, Math.min(count - 1, S.wnIndex || 0));
  let interacting = false, x0 = null, swiped = false;
  const cur = () => ((index % count) + count) % count;
  const step = () => Math.max(1, root.clientWidth);
  const paint = (animate) => {
    const pos = index >= count ? count : cur();
    S.wnIndex = pos % count;
    track.style.transition = animate && !reduce ? 'transform 280ms var(--ease-out)' : 'none';
    track.style.transform = 'translate3d(' + (-pos * step()) + 'px,0,0)';
    const shown = pos % count;
    track.querySelectorAll('.wn-card').forEach((el, i) => { if (i < count && i === shown) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true'); });
    root.querySelectorAll('[data-wn-i]').forEach(b => {
      const on = +b.dataset.wnI === shown;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  };
  const goIndex = (i) => {
    clearTimeout(bindWhatsNew.snap);
    const frame = L.whatsNewStep({ index: cur(), count, reduce, interacting }, { type: 'go', index: i });
    index = frame.index; interacting = frame.interacting; paint(true);
  };
  const advance = (dir) => {
    clearTimeout(bindWhatsNew.snap);
    const at = cur();
    if (reduce) { index = (at + dir + count) % count; paint(false); return; }
    if (dir > 0 && at === count - 1) {
      index = count; paint(true);
      bindWhatsNew.snap = setTimeout(() => { index = 0; paint(false); }, 280);
      return;
    }
    if (dir < 0 && at === 0) {
      index = count; paint(false);
      requestAnimationFrame(() => requestAnimationFrame(() => { index = count - 1; paint(true); }));
      return;
    }
    index = at + dir; paint(true);
  };
  root.addEventListener('pointerdown', e => {
    const frame = L.whatsNewStep({ index, count, reduce, interacting }, 'down');
    interacting = frame.interacting; x0 = e.clientX; swiped = false;
    if (root.setPointerCapture) { try { root.setPointerCapture(e.pointerId); } catch { } }
  });
  const release = e => {
    if (!interacting && x0 == null) return;
    const frame = L.whatsNewStep({ index, count, reduce, interacting }, 'up');
    interacting = frame.interacting;
    const dx = x0 == null || !e || e.clientX == null ? 0 : e.clientX - x0;
    x0 = null;
    swiped = Math.abs(dx) >= 36;
    if (dx <= -36) advance(1); else if (dx >= 36) advance(-1);
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  root.addEventListener('click', e => {
    if (!swiped) return;
    swiped = false; e.preventDefault(); e.stopPropagation();
  }, true);
  root.querySelectorAll('[data-wn-i]').forEach(b => b.addEventListener('click', () => goIndex(+b.dataset.wnI)));
  paint(false);
  bindWhatsNew.rz = () => { if (document.querySelector('[data-wn]') === root) paint(false); };
  addEventListener('resize', bindWhatsNew.rz);
  if (L.whatsNewStep({ index, count, reduce, interacting: false }, 'tick').auto) {
    bindWhatsNew.t = setInterval(() => {
      if (index >= count) return;
      const frame = L.whatsNewStep({ index: cur(), count, reduce, interacting }, 'tick');
      if (!frame.auto || frame.index === cur()) return;
      advance(1);
    }, WN_MS);
  }
}
function ladderHtml(v) {
  const MS = [[1, 'starter'], [3, 'connector'], [5, 'ambassador'], [10, 'captain'], [20, 'legend']];
  const n = (v && v.joined) || 0;
  return `<ol class="ladder">${MS.map(([at, id]) => {
    const on = n >= at; const next = !on && (!v.next || v.next.at === at);
    return `<li class="${on ? 'on' : ''}${next ? ' next' : ''}"><span class="dot">${on ? ico('check', 14) : at}</span><span class="lb"><b>${esc(badgeName(id))}</b><small>${esc(tx('invite.friendsJoined', { n: at }))}</small></span></li>`;
  }).join('')}</ol>`;
}
async function loadInvite(force) {
  if (S.invite && S.invite.qr && !force) return S.invite;
  try { S.invite = await api('/api/invite'); }
  catch (e) { S.invite = S.invite || (S.data && S.data.invite) || null; S.inviteErr = e.message || tx('invite.loadFailed'); }
  return S.invite;
}
function prettyInvite(v) {
  if (!v) return '';
  return v.pretty || String(v.link || '').replace(/^https:\/\//i, '');
}
function shareInvite() {
  const v = invData(); if (!v || !v.link) { toast(tx('invite.linkLoading')); return; }
  hap('medium');
  const text = v.shareText || tx('invite.sharePitch', { link: prettyInvite(v) });
  // Telegram's share sheet shows text first, then the url param — so the link stays last.
  const body = text.replace(/\n(?:https:\/\/)?t\.me\/\S+\s*$/i, '').trim();
  const u = `https://t.me/share/url?url=${encodeURIComponent(v.link)}&text=${encodeURIComponent(body)}`;
  try {
    if (tg && typeof tg.shareMessage === 'function' && v.preparedId) { tg.shareMessage(v.preparedId); return; }
    if (tg && tg.openTelegramLink) { tg.openTelegramLink(u); return; }
  } catch {}
  if (navigator.share) { navigator.share({ title: tx('app.name'), text }).catch(() => {}); return; }
  open(u, '_blank', 'noopener');
}
async function copyInvite(withText) {
  const v = invData(); if (!v || !v.link) { toast(tx('invite.linkLoading')); return; }
  const val = withText ? (v.shareText || prettyInvite(v)) : prettyInvite(v);
  try { await navigator.clipboard.writeText(val); hap('ok'); toast(withText ? tx('invite.msgCopiedKakao') : tx('invite.linkCopied')); }
  catch {
    const ta = document.createElement('textarea'); ta.value = val; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(withText ? tx('invite.msgCopied') : tx('invite.linkCopied')); hap('ok'); } catch { toast(tx('invite.copyFailed')); } ta.remove();
  }
}
async function qrSheet() {
  const v = await loadInvite(true);
  if (!v || !v.qr) { toast(tx('invite.qrUnavailable')); return; }
  openSheet(`<div class="sh-hero"><div class="k">${esc(tx('invite.qrKicker'))}</div><h3 id="sheetTitle">${esc(tx('invite.scanToJoin'))}</h3><p>${esc(tx('invite.qrHint'))}</p></div>
    <div class="qr-box" role="img" aria-label="${esc(tx('invite.qrAria'))}">${v.qr}</div>
    <p class="qr-link">${esc(prettyInvite(v) || v.link)}</p>
    <div class="btnrow"><button class="btn" data-act="invitecopy">${ICO.copy}${esc(tx('invite.copyLink'))}</button><button class="btn ghost" data-act="inviteshare">${ICO.share}${esc(tx('common.share'))}</button></div>`);
}
function invitePromptedHere() { try { return !!localStorage.getItem('ks_invite_prompted'); } catch { return false; } }
function invitePromptedCloud() {
  if (!(tg && tg.CloudStorage)) return Promise.resolve(false);
  return new Promise(res => { try { tg.CloudStorage.getItem('ks_invite_prompted', (e, v) => res(!e && !!v)); setTimeout(() => res(false), 1200); } catch { res(false); } });
}
// Remembered in all three places because Telegram's WebView can wipe localStorage between opens.
function markInvitePrompted() {
  const at = String(Date.now());
  try { localStorage.setItem('ks_invite_prompted', at); } catch {}
  try { tg && tg.CloudStorage && tg.CloudStorage.setItem('ks_invite_prompted', at); } catch {}
  try { api('/api/invite/prompted', {}).catch(() => {}); } catch {}
}
function maybeInvitePrompt(afterSignIn) {
  // Only right after the first successful sign-in. A plain reopen never shows this sheet.
  if (!afterSignIn) return;
  if (invData() && invData().prompted) return;
  if (invitePromptedHere()) return;
  if (Q.has('shot') && !Q.has('prompt')) return;
  setTimeout(async () => {
    const v = await loadInvite(false);
    if (!v || !v.link || v.prompted) return;
    if (await invitePromptedCloud()) return;
    markInvitePrompted();
    openSheet(`<div class="sh-hero invite-hero"><div class="k">${esc(afterSignIn ? tx('invite.allSet') : tx('invite.shareApp'))}</div><h3 id="sheetTitle">${esc(tx('invite.bringClassmates'))}</h3><p>${esc(tx('invite.promptBody'))}</p></div>
      <div class="inv-msg"><b>EN</b> Kyungsung timetable, grades, deadlines and campus news in English.<br><b>KO</b> 경성대 시간표·성적·과제 마감·캠퍼스 소식을 영어로.</div>
      <button class="btn full" data-act="inviteshare">${ICO.share}${esc(tx('invite.shareTelegram'))}</button>
      <div class="btnrow" style="margin-top:10px"><button class="btn ghost" data-act="invitecopytext">${ICO.copy}${esc(tx('invite.copyMessage'))}</button><button class="btn ghost" data-act="inviteqr">${ICO.qr}${esc(tx('invite.qr'))}</button></div>
      <button class="link" style="margin:14px auto 0;display:block" data-act="closesheet">${esc(tx('invite.maybeLater'))}</button>`);
  }, 900);
}
function claimStartRef() {
  let raw = '';
  try { raw = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || Q.get('tgWebAppStartParam') || Q.get('ref') || Q.get('startapp') || ''; } catch {}
  if (!raw || DEMO) return;
  api('/api/invite/claim', { code: raw }).catch(() => {});
}

// ---------- contacts & email ----------
const OFFICES = [
  { id: 'o1', nameKey: 'contacts.officeAcademic', roleKey: 'contacts.officeAcademicRole', email: '', office: 1 },
  { id: 'o2', nameKey: 'contacts.officeIntl', roleKey: 'contacts.officeIntlRole', email: '', office: 1 },
  { id: 'o3', nameKey: 'contacts.officeSupport', roleKey: 'contacts.officeSupportRole', email: '', office: 1 },
  { id: 'o4', nameKey: 'contacts.officeMain', roleKey: 'contacts.officeMainRole', email: '', office: 1 },
];
function officeTx(c) { return { ...c, name: c.nameKey ? tx(c.nameKey) : c.name, role: c.roleKey ? tx(c.roleKey) : c.role }; }
// The professor directory is ~100 KB of data that almost no screen needs on first paint. It is fetched once in idle
// time (or when Contacts opens) and render() is called when it arrives so email matches appear without a reload.
const FACULTY_SRC = '/faculty-data.js?v=7c60e32f2f';
let facultyReq = null;
function loadFacultyData() {
  if (typeof KSFaculty !== 'undefined' || facultyReq) return;
  facultyReq = new Promise(resolve => {
    const s = document.createElement('script');
    s.src = FACULTY_SRC; s.async = true;
    s.onload = () => { facultyReq = null; resolve(); try { render(); } catch {} };
    s.onerror = () => { facultyReq = null; resolve(); };
    document.head.appendChild(s);
  });
}
function loadFacultyIdle() {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => loadFacultyData(), { timeout: 2000 });
  else setTimeout(loadFacultyData, 200);
}
function facultyApi() { return (typeof KSFaculty !== 'undefined' && KSFaculty) ? KSFaculty : { isPlausibleProfessorName: n => !!n, sameProfessorName: (a, b) => L.norm(a) === L.norm(b), matchProfessorEmail: () => null, officialEmail: e => e, tokens: n => String(n || '').trim().split(/\s+/) }; }
function betterProfName(cur, next, nextType) {
  const F = facultyApi();
  const score = (n, typ) => (typ === 'timetable' ? 8 : typ === 'instructor' ? 4 : 0) + F.tokens(n || '').length * 2 + String(n || '').length / 40;
  return (!cur || score(next, nextType) > score(cur.name, cur.type)) ? { name: next, type: nextType } : cur;
}
function savedForProfessor(name, course, saved) {
  const F = facultyApi(); const d = D();
  const hits = (saved || []).filter(s => s && s.name && F.sameProfessorName(s.name, name));
  if (!hits.length) return null;
  const cc = course && d.C.find(course);
  return hits.find(s => s.course && cc && d.C.find(s.course) === cc) || hits.find(s => !s.course) || hits[0];
}
function contacts() {
  const d = D(); const F = facultyApi(); const saved = S.contacts || [];
  const groups = new Map();
  priv().filter(i => i.professor && F.isPlausibleProfessorName(i.professor)).forEach(i => {
    const c = L.courseName(i); const cc = d.C.find(c); const ck = cc ? cc.k : L.norm(c);
    if (!groups.has(ck)) groups.set(ck, []);
    groups.get(ck).push(i);
  });
  const out = []; const usedSaved = new Set();
  for (const [, list] of groups) {
    const clusters = [];
    for (const i of list) {
      const hit = clusters.find(cl => F.sameProfessorName(cl.name, i.professor, { sameCourse: true }));
      if (hit) {
        const pick = betterProfName({ name: hit.name, type: hit.type }, i.professor, i.type);
        hit.name = pick.name; hit.type = pick.type;
        if (i.email && !hit.email) { hit.email = i.email; hit.emailSource = i.emailSource || ''; }
        hit.course = hit.course || L.courseName(i);
      } else clusters.push({ name: i.professor, type: i.type, email: i.email || '', emailSource: i.emailSource || '', course: L.courseName(i) });
    }
    for (const cl of clusters) {
      const ck = (d.C.find(cl.course) || { k: L.norm(cl.course) }).k;
      const key = L.norm(cl.name) + ck;
      if (out.some(p => p._key === key)) continue;
      const ov = savedForProfessor(cl.name, cl.course, saved);
      if (ov) usedSaved.add(ov.id);
      const dir = F.matchProfessorEmail(cl.name);
      const ownEmail = F.officialEmail(cl.email);
      const email = (ov && F.officialEmail(ov.email)) || ownEmail || (dir && dir.email) || '';
      const emailSource = (ov && F.officialEmail(ov.email)) ? '' : (ownEmail ? (cl.emailSource || '') : '');
      out.push({ id: 'p' + key.slice(0, 30), _key: key, name: cl.name, email, emailSource, role: cl.course, course: cl.course, synced: 1, savedEmail: !!(ov && ov.email), overrideId: ov && ov.id });
    }
  }
  const manuals = saved.filter(c => c && c.name && !usedSaved.has(c.id) && !out.some(p => F.sameProfessorName(p.name, c.name) && (!c.course || (d.C.find(c.course) && d.C.find(p.course) === d.C.find(c.course))))).map(c => ({ ...c, manual: 1 }));
  return out.concat(manuals, OFFICES.map(officeTx));
}
setInterval(() => { const el = document.getElementById('otpcd'); if (!el || !el.dataset.exp) return; const ms = Date.parse(el.dataset.exp) - Date.now(); if (ms <= 0) { if (!el.dataset.done) { el.dataset.done = 1; render(); } return; } el.textContent = tx('connect.expiresIn', { time: Math.floor(ms / 6e4) + ':' + String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0') }); }, 1000);
async function aiSend(text) {
  const q = (text || (($('#aiq') || {}).value || '')).trim(); if (!q || S.aiBusy) return;
  S.aiLastQ = q;
  const before = ((S.data && S.data.eclass) || {}).ai || {};
  if (before.limit && before.left <= 0) { S.ai = (S.ai || []).concat({ t: tx('ai.noUsesLeft', { time: kclock(before.resetAt) }) }); render(); return; }
  S.ai = (S.ai || []).concat({ me: 1, t: q }); S.aiBusy = 1; render();
  try {
    const r = await api('/private/eclass-ai', { url: '', method: 'POST', body: { message: q } }); let t = r.body || ''; try { const j = JSON.parse(t); t = j.answer || j.message || j.content || j.text || t; } catch {}
    S.ai.push({ t: String(t).slice(0, 4000) || tx('ai.emptyReply') });
    if (r && r.ai && S.data && S.data.eclass) S.data.eclass.ai = r.ai;
  } catch (e) {
    const j = e.body || {};
    if (j.ai && S.data && S.data.eclass) S.data.eclass.ai = j.ai;
    else if (before.limit && S.data && S.data.eclass) S.data.eclass.ai = { ...before, used: (before.used || 0) + 1, left: Math.max(0, (before.left || 0) - 1) };
    const t = e.timeout ? tx('ai.timeout') : j.error === 'rate_limited' ? tx('ai.noUsesLeft', { time: kclock((j.ai || {}).resetAt) }) : e.message === 'no_session' || e.message === 'session_expired' ? tx('ai.sessionEnded') : e.message === 'not_configured' ? tx('ai.notLinked') : tx('ai.error', { message: e.message });
    S.ai.push({ t, err: 1 });
  }
  S.aiBusy = 0; render();
}
async function loadContacts() { try { S.contacts = (await api('/api/contacts')).contacts || []; S.contactsErr = null; } catch (e) { S.contacts = S.contacts || []; S.contactsErr = e.message || tx('common.error'); } }
async function saveContacts(list) { const prev = S.contacts; S.contacts = list; render(); try { S.contacts = (await api('/api/contacts', { contacts: list })).contacts; hap('ok'); toast(tx('contacts.saved')); } catch { S.contacts = prev; hap('error'); toast(tx('contacts.saveFailed')); } render(); }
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
  const n = studentName(tx('app.student'));
  const p = m.prof || (lang === 'ko' ? '' : '') || (lang === 'ko' ? '교수' : ''); const c = m.course || (lang === 'ko' ? '수업명' : tx('mail.courseFallback'));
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
  const m = S.mail || {}; const text = `${tx('mail.toLine', { to: m.to })}\n${tx('mail.subjectLine', { subject: m.subject })}\n\n${m.body}`;
  if (a === 'send') {
    if (!m.to) { toast(tx('mail.needAddress')); hap('warning'); $('[data-mf=to]') && $('[data-mf=to]').focus(); return; }
    hap('medium'); const url = `mailto:${encodeURIComponent(m.to).replace(/%40/g, '@')}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
    if (tg && tg.openLink) { try { tg.openLink(url); } catch { location.href = url; } } else location.href = url;
    toast(tx('mail.openingApp'));
  }
  if (a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => { hap('ok'); toast(tx('common.copied')); }, () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(tx('common.copied')); }); }
  if (a === 'share') { hap('medium'); const u = `https://t.me/share/url?url=${encodeURIComponent(m.subject || tx('mail.emailDraft'))}&text=${encodeURIComponent((m.to ? tx('mail.toLine', { to: m.to }) + '\n\n' : '') + m.body)}`; tg && tg.openTelegramLink ? tg.openTelegramLink(u) : open(u, '_blank', 'noopener'); }
}
function addContactSheet(existing) {
  const e = existing || {};
  const f = (id, l, ph, type = 'text', val = '') => `<label class="fld"><span>${l}</span><input id="c_${id}" type="${type}" placeholder="${esc(ph)}" value="${esc(val)}" autocomplete="off" ${id === 'name' && e.synced ? 'readonly' : ''}></label>`;
  const editing = !!(e.id || e.name);
  openSheet(`<div class="sh-hero" style="--c:#FF5FA2"><div class="k">${esc(editing ? tx('contacts.editEmail') : tx('contacts.sheetKicker'))}</div><h3>${esc(editing ? tx('contacts.editTitle') : tx('contacts.sheetTitle'))}</h3><p>${esc(editing ? tx('contacts.editHint') : tx('contacts.sheetHint'))}</p></div><div class="gap12" style="margin-top:16px">${f('name', tx('contacts.fieldName'), tx('contacts.phName'), 'text', e.name || '')}${f('email', tx('contacts.fieldEmail'), tx('contacts.phEmail'), 'email', e.email || '')}${f('course', tx('contacts.fieldCourse'), tx('contacts.phCourse'), 'text', e.course || '')}${e.synced ? '' : f('role', tx('contacts.fieldRole'), tx('contacts.phRole'), 'text', e.role || '')}<input type="hidden" id="c_id" value="${esc(e.overrideId || (e.manual ? e.id : '') || '')}"></div><button class="btn full" style="margin-top:20px" data-act="savecontact">${esc(editing ? tx('contacts.saveEmail') : tx('contacts.save'))}</button>`);
}
const avatar = (n, col) => `<span class="av" style="--c:${col}">${esc((String(n).replace(/^prof(essor)?\.?\s*/i, '')[0] || '?').toUpperCase())}</span>`;
// Written only from what the code does: worker.js handleLogin/guardedLogin, store.js SEALED rows, vault.js AES-256-GCM,
// the eclass:jar row, and the sign-out / disconnect / forget-password / delete paths.
function passwordFactsHtml() {
  const h = (t, b) => `<h4>${esc(t)}</h4><p>${esc(b)}</p>`;
  return `<div class="pn">
    ${h(tx('password.sentTitle'), tx('password.sentBody'))}
    ${h(tx('password.savedTitle'), tx('password.savedBody'))}
    ${h(tx('password.fpTitle'), tx('password.fpBody'))}
    ${h(tx('password.eclassTitle'), tx('password.eclassBody'))}
    ${h(tx('password.neverTitle'), tx('password.neverBody'))}
    ${h(tx('password.removeTitle'), tx('password.removeBody'))}
  </div>`;
}
SUBS_EXTRA = {
  password() {
    return `<div class="pw-screen">` + subHero(tx('password.title'), tx('password.sub'), 'icon_settings_256.svg') + `<div class="wrap tab-clear"><section class="sec"><div class="pw-card">${passwordFactsHtml()}<p class="pw-link"><button type="button" class="link" data-act="privacyopen">${esc(tx('privacy.title'))}</button></p></div></section></div></div>`;
  },
  ai() {
    const ec = (S.data && S.data.eclass) || {}; const msgs = S.ai || [];
    const h = subHero(tx('ai.title'), tx('ai.sub'), 'icon_eclass_256.svg');
    let body;
    if (!ec.connected) body = `<div class="glass caught"><span class="em">🔐</span><div><b>${esc(tx('ai.connectFirst'))}</b><p>${esc(tx('ai.connectHint'))}</p></div></div><div style="margin-top:12px"><button class="act" data-sub="sync">${esc(tx('ai.goSync'))}</button></div>`;
    else if (!ec.aiConfigured) body = `<div class="glass caught"><span class="em">🛠️</span><div><b>${esc(tx('ai.notLinked'))}</b><p>${esc(tx('ai.notLinkedHint'))}</p></div></div>`;
    else {
      const aist = ec.ai || {};
      const exhausted = !!(aist.limit && aist.left <= 0);
      const meter = aist.limit ? `<p class="note" style="margin:0 4px 10px">${esc(tx('ai.usesLeft', { left: aist.left, total: aist.limit }))}</p>` : '';
      const left = aist.limit ? Math.max(0, aist.left) : 0;
      const meter = aist.limit ? `<div class="ai-meter${exhausted ? ' empty' : ''}" role="status"><div class="ai-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${aist.limit}" aria-valuenow="${left}"><i style="transform:scaleX(${exhausted ? 0 : left / aist.limit})"></i></div><p>${esc(exhausted ? tx('ai.noUsesLeft', { time: kclock(aist.resetAt) }) : tx('ai.usesLeft', { left, total: aist.limit }))}</p></div>` : '';
      body = `<div class="glass rows">${msgs.length ? msgs.map(m => `<div class="row in"><div class="bd"><div class="s">${esc(m.me ? tx('ai.you') : tx('ai.bot'))}</div><div class="t" style="white-space:pre-wrap;font-weight:${m.me ? 700 : 500}">${esc(m.t)}</div>${m.err ? `<div style="margin-top:8px"><button class="act" data-act="airetry">${esc(tx('ai.retry'))}</button></div>` : ''}</div></div>`).join('') : `<div class="row"><div class="bd"><div class="s">${esc(tx('ai.askAnything'))}</div></div></div>`}</div>
      ${meter}<div style="display:flex;gap:8px;margin-top:12px"><label class="search" style="flex:1"><input id="aiq" placeholder="${esc(tx('ai.placeholder'))}" aria-label="${esc(tx('ai.questionAria'))}"></label><button class="act" data-act="aisend" ${S.aiBusy ? 'disabled' : ''}>${S.aiBusy ? '…' : esc(tx('ai.send'))}</button></div>`;
    }
    return h + `<div class="wrap"><section class="sec">${body}</section></div>`;
  },
  contacts() {
    loadFacultyData();
    if (!S.contacts && !S.cLoading) { S.cLoading = 1; loadContacts().then(() => { S.cLoading = 0; render(); }); }
    const cs = contacts(); const d = D(); const profs = cs.filter(c => !c.office);
    const row = (c, i) => {
      const mailLbl = c.email || (c.office ? '' : tx('contacts.emailNotFound'));
      const sub = [c.role || c.course].filter(Boolean).join(' · ');
      const edit = c.office ? '' : `<button class="mailbtn" data-cedit="${esc(c.id)}" aria-label="${esc(tx('contacts.editAria', { name: c.name }))}">${I.gear}</button>`;
      const missing = !c.email && !c.office;
      // No address on file: the shadowed "Add email" opens the same paste-email sheet as the gear.
      const mailAct = missing
        ? `<button class="act ghosty" data-cedit="${esc(c.id)}" aria-label="${esc(tx('contacts.addEmail'))}">${I.mail}<span>${esc(tx('contacts.addEmail'))}</span></button>`
        : `<button class="act" data-cct="${esc(c.id)}">${I.mail}<span>${esc(tx('contacts.email'))}</span></button>`;
      const srcKey = { syllabus: 'contacts.fromSyllabus', 'eclass-profile': 'contacts.fromEclassProfile', announcement: 'contacts.fromAnnouncement', directory: 'contacts.fromDirectory' }[c.emailSource];
      const srcLine = c.email && srcKey ? `<div class="s" style="font-size:11px;opacity:.62;margin-top:2px">${esc(tx(srcKey))}</div>` : '';
      const mailLine = c.email ? `<div class="s">${esc(c.email)}</div>${srcLine}` : (missing ? `<div class="s mail-missing">${esc(mailLbl)}</div>` : '');
      const del = c.manual ? `<button class="mailbtn" data-cdel="${esc(c.id)}" aria-label="${esc(tx('contacts.deleteAria'))}">✕</button>` : '';
      return `<div class="row crow in" style="animation-delay:${i * 30}ms">${avatar(c.name, c.office ? '#4C8DFF' : d.C.color(c.course))}<div class="bd"><div class="crow-h"><div class="crow-id"><div class="t">${esc(c.name)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div><div class="crow-acts">${del}${edit}${mailAct}</div></div>${mailLine}</div></div>`;
    };
    return subHero(tx('contacts.title'), tx('contacts.sub'), 'icon_portal_256.svg') + (S.contactsErr ? `<div class="banner danger in"><div class="bt2"><b>${esc(tx('home.refreshFailed'))}</b><span>${esc(S.contactsErr)}</span></div><button class="btn btn-primary banner-cta" data-act="retrycontacts">${esc(tx('common.retry'))}</button></div>` : '') + `<div class="wrap tab-clear"><section class="sec"><button class="btn full" data-act="addcontact">+ ${esc(tx('contacts.add'))}</button></section>
      <section class="sec">${secH(tx('contacts.professors'), profs.length)}${profs.length ? `<div class="glass rows">${profs.map(row).join('')}</div>` : `<div class="glass caught"><span class="em">👩‍🏫</span><div><b>${esc(tx('contacts.noProfessors'))}</b><p>${esc(tx('contacts.noProfessorsHint'))}</p></div></div>`}</section>
      <section class="sec">${secH(tx('contacts.offices'), OFFICES.length)}<div class="glass rows">${OFFICES.map(officeTx).map(row).join('')}</div><p class="muted" style="font-size:12px;margin:8px 4px 0">${esc(tx('contacts.officesHint'))}</p></section>
      <section class="sec"><button class="btn ghost full" data-cct="__blank" onclick="">${esc(tx('contacts.writeNew'))}</button></section></div>`;
  },
  compose() {
    const m = S.mail || (S.mail = { to: '', subject: '', body: '', tpl: null, lang: 'en', course: '', prof: '' });
    const chip = (attr, v, l, on) => `<button class="tchip ${on ? 'on' : ''}" ${attr}="${v}">${l}</button>`;
    const tplLabel = (k) => tx({ absence: 'mail.tplAbsence', question: 'mail.tplQuestion', meeting: 'mail.tplMeeting' }[k] || '') || k;
    const sub = m.prof ? tx('mail.toNamed', { name: m.prof }) + (m.course ? ' · ' + m.course : '') : tx('mail.writeEmail');
    return subHero(tx('mail.compose'), esc(sub), 'icon_news_256.svg') + `<div class="wrap"><section class="sec"><div class="tchips">${Object.keys(TPL).map(k => chip('data-tpl', k, tplLabel(k), m.tpl === k)).join('')}</div>
      <div class="tchips" style="margin-top:8px">${chip('data-lang', 'en', tx('mail.english'), m.lang === 'en')}${chip('data-lang', 'ko', tx('mail.korean'), m.lang === 'ko')}</div></section>
      <section class="sec gap12"><label class="fld"><span>${esc(tx('mail.to'))}</span><input data-mf="to" type="email" inputmode="email" placeholder="${esc(tx('mail.toPlaceholder'))}" value="${esc(m.to)}" autocomplete="off"></label>${m.to ? '' : `<p class="muted" style="font-size:12px;line-height:16px;margin:6px 2px 0">${esc(tx('mail.toMissingHint'))}</p>`}
      <label class="fld"><span>${esc(tx('mail.subject'))}</span><input data-mf="subject" placeholder="${esc(tx('mail.subject'))}" value="${esc(m.subject)}"></label>
      <label class="fld"><span>${esc(tx('mail.body'))}</span><textarea data-mf="body" rows="6" placeholder="${esc(tx('mail.bodyPlaceholder'))}">${esc(m.body)}</textarea></label>
      <button class="btn full" data-mailact="send">${I.mail.replace('<svg', '<svg width="18" height="18" fill="none" stroke="#fff" stroke-width="2"')}${esc(tx('mail.openInApp'))}</button>
      <div style="display:flex;gap:8px"><button class="btn ghost" style="flex:1" data-mailact="copy">${esc(tx('common.copy'))}</button><button class="btn ghost" style="flex:1" data-mailact="share">${esc(tx('mail.shareTelegram'))}</button></div>
      <p class="muted" style="font-size:12px;line-height:16px;text-align:center">${esc(tx('mail.nothingSent'))}</p></section></div>`;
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
const stateOf = a => a.sub ? ['ok', tx('asg.submitted')] : a.over ? ['over', tx('common.overdue')] : a.l ? [a.l.level, tx('asg.timeLeft', { time: fmtLeft(a.l) })] : ['cool', tx('asg.noDueDate')];
function asgRow(a, i) {
  const [lv, stLabel] = stateOf(a);
  return `<button class="row in" style="animation-delay:${Math.min(i, 10) * 35}ms" data-asg="${esc(a.key)}"><span class="stripe" style="background:${a.color};color:${a.color}"></span><div class="bd"><div class="t">${esc(a.it.title)}</div><div class="s">${esc(a.it.course || tx('alerts.eclass'))}${a.l ? ' · ' + esc(fmtDue(a.l.d)) : ''}</div></div><span class="badge ${lv}">${a.sub ? I.check.replace('<svg', '<svg class="bi14"') : ''}${esc(stLabel)}</span></button>`;
}
const backHero = (t, sub, art, to, label) => hero({ kick: `<button class="link back" data-back="${to}">‹ ${label}</button>`, title: t, sub, art });
function asgBody(it) { // translated description with "Show original" toggle
  const ko = it.ko || {}; const orig = S.asgOrig && (ko.desc || ko.title);
  const title = orig && ko.title ? ko.title : it.title, desc = orig && ko.desc ? ko.desc : it.desc;
  return { title, desc, ko: !!orig, toggle: ko.desc || ko.title ? `<button class="act" data-act="asgorig">${orig ? esc(tx('asg.showTranslation')) : esc(tx('asg.showOriginal'))}</button>` : '' };
}
Object.assign(SUBS_EXTRA, {
  invite() {
    if (!S.invite && !S.inviteLoading) { S.inviteLoading = 1; loadInvite(true).then(() => { S.inviteLoading = 0; if (S.sub === 'invite') render(); }); }
    const v = invData() || {};
    const n = v.joined || 0, sn = v.signedIn || 0;
    const head = pageHead({ title: tx('invite.title'), sub: tx('invite.sub'), back: true, refresh: false });
    const nextTxt = v.next ? tx('invite.moreToBadge', { n: v.next.left, badge: badgeName(v.next.id, v.next.label) }) : tx('invite.allUnlocked');
    const progress = v.next ? Math.round(100 * (n - (v.earned && v.earned.length ? v.earned[v.earned.length - 1].at : 0)) / Math.max(1, v.next.at - (v.earned && v.earned.length ? v.earned[v.earned.length - 1].at : 0))) : 100;
    const inviteErr = S.inviteErr ? `<div class="banner danger in"><div class="bt2"><b>${esc(tx('home.refreshFailed'))}</b><span>${esc(S.inviteErr)}</span></div><button class="btn btn-primary banner-cta" data-act="retryinvite">${esc(tx('common.retry'))}</button></div>` : '';
    return head + inviteErr + `<div class="stack tab-clear">
      <section class="invite-hero-card">
        <span class="blob b1"></span><span class="blob b2"></span>
        <div class="ih-kicker">${esc(tx('invite.heroKicker'))}</div>
        <h2>${esc(tx('invite.heroTitle'))}<br><span>${esc(tx('invite.heroKo'))}</span></h2>
        <p>${esc(tx('invite.heroBody'))}</p>
        <div class="ih-stats">
          <div><b>${n}</b><span>${esc(tx('invite.friendsJoined', { n }))}</span></div>
          <div><b>${sn}</b><span>${esc(tx('invite.signedIn'))}</span></div>
          <div><b>${esc(badgeName(v.badgeId, v.badge) || '—')}</b><span>${esc(tx('invite.yourBadge'))}</span></div>
        </div>
      </section>
      <div class="card invite-actions">
        <button class="btn full big" data-act="inviteshare">${ICO.share}${esc(tx('invite.shareTelegram'))}</button>
        <div class="ia-row">
          <button class="btn ghost" data-act="invitecopy">${ICO.copy}${esc(tx('invite.copyLink'))}</button>
          <button class="btn ghost" data-act="inviteqr">${ICO.qr}${esc(tx('invite.qr'))}</button>
        </div>
        <button class="btn ghost full" data-act="invitecopytext">${ICO.copy}${esc(tx('invite.copyMessage'))}</button>
        <div class="link-pill" title="${esc(v.link || '')}"><span>${esc(prettyInvite(v) || v.link || tx('invite.loadingLink'))}</span></div>
      </div>
      <div class="card">
        <div class="card-h"><span class="title">${esc(tx('invite.milestones'))}</span><span class="sm">${nextTxt}</span></div>
        <div class="mbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0, Math.min(100, progress))}"><i style="width:${Math.max(4, Math.min(100, progress))}%"></i></div>
        ${ladderHtml(v)}
        <p class="note" style="margin-top:12px">${esc(tx('invite.badgeNote'))}</p>
      </div>
      <div class="card inv-preview">
        <div class="card-h"><span class="title">${esc(tx('invite.whatFriendsSee'))}</span></div>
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
    const h = backHero(tx('asg.title'), cName ? esc(cName) : esc(tx('asg.acrossCourses', { count: n.all, courses: new Set(A.map(a => a.ck)).size })), 'icon_eclass_256.svg', S.asgFrom || 'more', S.asgFrom === 'home' ? tx('nav.home') : tx('nav.more'));
    if (S.loading && !S.data && !S.err) return h + `<div class="wrap sec">${skel(4)}</div>`;
    const bar = (v, c) => `<div class="meter" style="--c:${c}"><i style="width:${n.all ? v / n.all * 100 : 0}%"></i></div>`;
    const summary = `<div class="glass asum in">${ring(n.all ? n.sub / n.all * 100 : null, 88, 9, 'var(--mint)', `<div style="text-align:center"><div class="rbig" style="font-size:22px;line-height:26px">${n.all ? Math.round(n.sub / n.all * 100) : 0}<small>%</small></div><div class="rlab">${esc(tx('asg.done'))}</div></div>`)}
      <div class="ak"><div><span>${esc(tx('asg.total'))}</span><b>${n.all}</b>${bar(n.all, 'var(--blue)')}</div><div><span>${esc(tx('asg.submitted'))}</span><b>${n.sub}</b>${bar(n.sub, 'var(--mint)')}</div><div><span>${esc(tx('asg.left'))}</span><b>${n.todo}</b>${bar(n.todo, 'var(--amber)')}</div><div><span>${esc(tx('common.overdue'))}</span><b class="${n.over ? 'bad' : ''}">${n.over}</b>${bar(n.over, 'var(--red)')}</div></div></div>`;
    const filt = seg('asg', [['todo', `${esc(tx('asg.toDo'))} <em>${n.todo}</em>`], ['sub', `${esc(tx('asg.submitted'))} <em>${n.sub}</em>`], ['over', `${esc(tx('common.overdue'))} <em>${n.over}</em>`], ['all', `${esc(tx('common.all'))} <em>${n.all}</em>`]], 'g4');
    const tools = `<div class="toolbar2">${cName ? `<button class="mini on" data-asgc="">${esc(shortCourse(cName))} ✕</button>` : `<span class="muted sm">${esc(tx('asg.allCourses'))}</span>`}<button class="act ghosty" data-act="asgsort" aria-label="${esc(tx('asg.sortAria'))}">${I.clock}${esc(S.asgDesc ? tx('asg.dueLatest') : tx('asg.dueSoonest'))}</button></div>`;
    const empty = { todo: ['🎉', tx('asg.emptyTodoTitle'), tx('asg.emptyTodoHint')], sub: ['📭', tx('asg.emptySubTitle'), tx('asg.emptySubHint')], over: ['✨', tx('asg.emptyOverTitle'), tx('asg.emptyOverHint')], all: ['📚', tx('asg.emptyAllTitle'), tx('asg.emptyAllHint')] }[f];
    return h + `<div class="wrap tab-clear"><section class="sec">${A0.length ? summary : ''}</section><section class="sec">${filt}${tools}</section><section class="sec" style="margin-top:12px">${dataSrc('eclass')}${list.length ? `<div class="glass rows">${list.map(asgRow).join('')}</div>` : `<div class="glass caught" ${f === 'todo' && n.all ? 'data-confetti="1"' : ''}><span class="em">${empty[0]}</span><div><b>${esc(empty[1])}</b><p>${esc(empty[2])}</p></div></div>`}</section></div>`;
  },
  assignment() {
    const a = findAsg(S.asgId); if (!a) return backHero(tx('asg.oneTitle'), tx('asg.notFound'), 'icon_eclass_256.svg', 'assignments', tx('asg.title')) + `<div class="wrap sec">${emptyBox(tx('asg.notFoundTitle'), tx('asg.notFoundHint'))}</div>`;
    const it = a.it; const [lv, stLabel] = stateOf(a); const b = asgBody(it); const l = a.l;
    const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '';
    const unitDay = tx('common.day');
    const cd = a.sub ? `<div class="cdown one"><div class="st okc">${I.check.replace('<svg', '<svg class="bi24"')}<b>${esc(tx('asg.submitted'))}</b><small>${esc(it.submittedAt || it.status || '')}</small></div></div>`
      : !l ? '' : l.ms < 0 ? `<div class="cdown one"><div class="st overc"><b>${esc(tx('common.overdue'))}</b><small>${esc(tx('asg.overdueDue', { when: fmtDue(l.d), ago: (L.left(it.due) && ago(l.d.toISOString())) || '' }))}</small></div></div>`
      : `<div class="cdown" id="acd">${(l.ms < 864e5 ? [[Math.floor(l.ms / 36e5), tx('common.hours')], [Math.floor(l.ms % 36e5 / 6e4), tx('common.min')], [Math.floor(l.ms % 6e4 / 1e3), tx('common.sec')]] : [[Math.floor(l.ms / 864e5), unitDay], [Math.floor(l.ms % 864e5 / 36e5), tx('common.hours')], [Math.floor(l.ms % 36e5 / 6e4), tx('common.min')]]).map(([v, u]) => `<div class="st ${l.level}c"><b>${v}</b><small>${esc(u)}</small></div>`).join('')}</div>`;
    const pts = it.points || it.pointsPossible || it.points_possible;
    const h = hero({ kick: `<button class="link back" data-back="assignments">‹ ${esc(tx('asg.title'))}</button>`, title: `<span class="ah ${b.ko ? 'ko' : ''}" lang="${b.ko ? 'ko' : 'en'}">${esc(b.title)}</span>`, sub: `<span class="cdot" style="background:${a.color}"></span>${esc(it.course || tx('alerts.eclass'))}`, art: 'icon_eclass_256.svg' });
    const statusLbl = a.sub ? tx('asg.submitted') : a.over ? tx('asg.notSubmittedOverdue') : tx('asg.notSubmitted');
    return h + `<div class="wrap"><section class="sec"><div class="stpill ${lv}">${esc(stLabel)}</div>${cd}</section>
      <section class="sec"><div class="glass pad in">${kv(tx('asg.due'), l ? esc(tx('asg.dueKst', { when: fmtDue(l.d) })) : `<span class="na">${esc(tx('asg.noDueDate'))}</span>`)}${kv(tx('asg.points'), pts ? esc(pts) : it.score ? esc(it.score) : `<span class="na">${esc(tx('asg.notListed'))}</span>`)}${kv(tx('asg.status'), `<span class="badge ${lv}">${esc(statusLbl)}</span>`)}${kv(tx('asg.course'), esc(it.course || '—'))}</div></section>
      <section class="sec">${secH(tx('asg.description'), null)}<div class="glass pad in">${b.desc ? `<div class="desc ${b.ko ? 'ko' : ''}" lang="${b.ko ? 'ko' : 'en'}" style="margin:0">${esc(b.desc)}</div>` : `<p class="muted">${esc(tx('asg.noDescription'))}</p>`}${b.toggle ? `<div style="margin-top:12px">${b.toggle}</div>` : ''}</div></section>
      <section class="sec"><div class="btnrow">${a.sub ? '' : `<button class="btn" data-sub="submit">${I.clip}${esc(tx('asg.submit'))}</button>`}${it.url ? `<button class="btn ghost" data-open="${esc(it.url)}">${I.ext}${esc(tx('asg.openEclass'))}</button>` : ''}<button class="btn ghost" data-mail="${esc(it.course || '')}">${I.mail}${esc(tx('asg.ask'))}</button></div></section></div>`;
  },
  submit() {
    const a = findAsg(S.asgId); if (!a) { S.sub = 'assignments'; return SUBS_EXTRA.assignments(); }
    const it = a.it; const m = S.sm || (S.sm = { step: 'form', files: [], text: '', comment: '' });
    const stepTitle = m.step === 'confirm' ? tx('subm.checkConfirm') : m.step === 'done' ? tx('asg.submitted') : m.step === 'handoff' ? tx('subm.finishInEclass') : m.step === 'error' ? tx('subm.notSubmitted') : tx('subm.title');
    const h = hero({ kick: `<button class="link back" data-back="assignment">‹ ${esc(tx('asg.oneTitle'))}</button>`, title: stepTitle, sub: `${esc(it.course || tx('alerts.eclass'))} · ${esc(it.title)}`, art: 'icon_eclass_256.svg' });
    const where = `<b>${esc(it.course || tx('alerts.eclass'))}</b> – <b>${esc(it.title)}</b>`;
    const filesHtml = m.files.length ? `<div class="glass rows">${m.files.map((f, i) => `<div class="row"><div class="ic fi">${I.doc}</div><div class="bd"><div class="t">${esc(f.name)}</div><div class="s">${fsize(f.size)} · ${esc((f.name.split('.').pop() || '').toUpperCase())}${f.size > MAXF ? ' · ' + esc(tx('subm.tooLarge')) : ''}</div></div>${m.step === 'form' ? `<button class="mailbtn" data-sfdel="${i}" aria-label="${esc(tx('subm.removeAria', { name: f.name }))}">✕</button>` : ''}</div>`).join('')}</div>` : '';
    if (m.step === 'done') return h + `<div class="wrap"><section class="sec"><div class="glass caught" data-confetti="1"><span class="em">🎉</span><div><b>${esc(tx('asg.submitted'))}</b><p>${esc(tx('subm.accepted'))}</p></div></div></section><section class="sec"><button class="btn full" data-back="assignment">${esc(tx('subm.backToAssignment'))}</button></section></div>`;
    if (m.step === 'handoff') return h + `<div class="wrap"><section class="sec"><div class="glass pad in handoff"><span class="em">🧭</span><b>${esc(tx('subm.uploadOffTitle'))}</b><p>${esc(m.files.length ? tx('subm.uploadOffBodyFiles') : tx('subm.uploadOffBody'))}</p></div></section>${filesHtml ? `<section class="sec">${secH(tx('subm.yourFiles'), m.files.length)}${filesHtml}</section>` : ''}<section class="sec"><div class="btnrow">${it.url ? `<button class="btn" data-open="${esc(it.url)}">${I.ext}${esc(tx('subm.openEclassAgain'))}</button>` : ''}${m.text ? `<button class="btn ghost" data-act="copysubtext">${esc(tx('subm.copyMyText'))}</button>` : ''}</div></section></div>`;
    if (m.step === 'error') return h + `<div class="wrap"><section class="sec"><div class="banner err in">${I.warn.replace('<svg', '<svg class="bi"')}<div class="bt"><b>${esc(tx('subm.nothingSubmitted'))}</b><span class="clamp2">${esc(m.err || tx('subm.unknownError'))}</span></div></div></section><section class="sec"><div class="btnrow"><button class="btn" data-act="subretry">${esc(tx('common.tryAgain'))}</button>${it.url ? `<button class="btn ghost" data-open="${esc(it.url)}">${I.ext}${esc(tx('asg.openEclass'))}</button>` : ''}</div></section></div>`;
    if (m.step === 'confirm') return h + `<div class="wrap"><section class="sec"><div class="glass pad in confirm"><div class="k">${esc(tx('subm.aboutTo'))}</div><div class="where">${where}</div>${a.l ? `<div class="s">${esc(a.over ? tx('subm.overdueWasDue', { when: fmtDue(a.l.d) }) : tx('subm.dueAt', { when: fmtDue(a.l.d) }))}</div>` : ''}</div></section>
      <section class="sec">${secH(tx('subm.files'), m.files.length)}${filesHtml || `<p class="muted">${esc(tx('subm.noFiles'))}</p>`}</section>
      ${m.text ? `<section class="sec">${secH(tx('subm.textEntry'), null)}<div class="glass pad desc" style="margin:0">${esc(m.text)}</div></section>` : ''}${m.comment ? `<section class="sec">${secH(tx('subm.comment'), null)}<div class="glass pad desc" style="margin:0">${esc(m.comment)}</div></section>` : ''}
      <section class="sec"><p class="note">${esc(tx('subm.uploadNote'))}</p><div class="btnrow"><button class="btn ghost" data-act="subedit">${esc(tx('common.edit'))}</button><button class="btn" data-act="subgo" ${S.subBusy ? 'disabled' : ''}>${I.ext}${esc(tx('subm.opensInEclass'))}</button></div></section></div>`;
    return h + `<div class="wrap"><section class="sec"><label class="drop in" for="sfile"><span class="ti">${I.clip}</span><b>${esc(tx('subm.addFiles'))}</b><small>${esc(tx('subm.addFilesHint'))}</small><input id="sfile" type="file" multiple accept=".pdf,.doc,.docx,.hwp,.ppt,.pptx,.xlsx,.zip,.txt,image/*"></label></section>
      ${filesHtml ? `<section class="sec">${secH(tx('subm.attached'), m.files.length)}${filesHtml}</section>` : ''}
      <section class="sec"><div class="fld"><label for="stext">${esc(tx('subm.textEntry'))} <span class="opt">${esc(tx('common.optional'))}</span></label><textarea id="stext" data-sm="text" rows="5" placeholder="${esc(tx('subm.textPlaceholder'))}">${esc(m.text)}</textarea></div>
      <div class="fld"><label for="scom">${esc(tx('subm.commentLabel'))} <span class="opt">${esc(tx('common.optional'))}</span></label><textarea id="scom" data-sm="comment" rows="2" placeholder="${esc(tx('subm.commentPlaceholder'))}">${esc(m.comment)}</textarea></div></section>
      <section class="sec"><button class="btn full" data-act="subreview" ${m.files.length || m.text.trim() ? '' : 'disabled'}>${esc(tx('subm.review'))}</button><p class="note" style="margin-top:12px">${esc(tx('subm.reviewNote'))}</p></section></div>`;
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
  const cd = l => l.ms < 0 ? `<div style="grid-column:span 3"><b style="color:var(--red)">${esc(tx('common.overdue'))}</b><small>${esc(fmtLeft(l))}</small></div>` : (() => { const a = l.ms; return `<div><b>${Math.floor(a / 864e5)}</b><small>${esc(tx('common.day'))}</small></div><div><b>${Math.floor(a % 864e5 / 36e5)}</b><small>${esc(tx('common.hours'))}</small></div><div><b>${Math.floor(a % 36e5 / 6e4)}</b><small>${esc(tx('common.min'))}</small></div>`; })();
  const translated = isTranslated(it);
  const titleKo = it.ko && it.ko.title && it.ko.title !== it.title ? String(it.ko.title) : '';
  const descKo = it.ko && it.ko.desc && it.ko.desc !== it.desc ? String(it.ko.desc) : '';
  const noticeLike = !l && (it.type === 'notice' || it.type === 'announcement');
  const badge = translated ? `<span class="badge tint-brand">${esc(tx('updates.translated'))}</span>` : '';
  const when = it.date ? `<span class="notice-when">${esc(shortDate(it.date))}</span>` : '';
  const hero = noticeLike
    ? `<div class="sh-hero notice-hero" style="--c:${col}"><div class="k notice-k"><span class="notice-src">${esc(it.course || it.label || tabLabel(it.tab))}</span>${badge}${when}</div><h3${titleKo ? ' lang="en"' : ''}>${esc(it.title)}</h3></div>`
    : `<div class="sh-hero" style="--c:${col}"><div class="k">${esc(tabLabel(it.tab))}${it.type && it.type !== 'notice' ? ' · ' + esc(fmtItemType(it.type)) : ''}</div><h3>${esc(it.title)}</h3>${it.course || it.label ? `<p>${esc(it.course || it.label)}</p>` : ''}</div>`;
  const body = it.desc ? `<div class="desc notice-body">${esc(it.desc)}</div>` : (noticeLike ? `<p class="note">${esc(tx('updates.noBody'))}</p>` : '');
  const origBits = [];
  if (titleKo) origBits.push(`<p lang="ko" class="ko">${esc(titleKo)}</p>`);
  if (descKo) origBits.push(`<p lang="ko" class="ko">${esc(descKo)}</p>`);
  const otherKo = it.ko ? Object.entries(it.ko).filter(([k, v]) => v && k !== 'title' && k !== 'desc' && v !== it[k]).map(([, v]) => `<p lang="ko" class="ko">${esc(v)}</p>`).join('') : '';
  const orig = (origBits.length || otherKo)
    ? `<details class="orig-ko" open><summary><span class="when-open">${esc(tx('updates.hideOriginal'))}</span><span class="when-closed">${esc(tx('updates.showOriginal'))}</span></summary><div class="orig-k">${esc(tx('updates.originalKo'))}</div>${origBits.join('')}${otherKo}</details>`
    : '';
  const kvs = noticeLike ? '' : `<div class="kvs">${kv(tx('sheet.due'), l ? fmtDue(l.d) : '')}${kv(tx('sheet.score'), it.score)}${kv(tx('sheet.status'), fmtItemStatus(it.status))}${kv(tx('sheet.date'), it.date)}${kv(tx('sheet.professor'), it.professor)}${kv(tx('sheet.credits'), it.credits)}</div>`;
  const openBtn = it.url ? `<button class="btn full" style="margin-top:20px" data-open="${esc(it.url)}">${esc(tx('sheet.openOriginal'))} ↗</button>` : '';
  openSheet(`${hero}${l ? `<div class="cdown" id="cd">${cd(l)}</div>` : ''}${kvs}${body}${orig}${openBtn}`);
  if (l && l.ms > 0) openSheet.t = setInterval(() => { const n = L.left(it.due), e = $('#cd'); if (e && n) e.innerHTML = cd(n); }, 30000);
}
function statTiles(r, col) {
  const a = r.attCnt; const sc = r.total ? esc(r.total.label) : r.pct != null ? Math.round(r.pct) : null;
  const t2 = sc != null ? `<div class="st"><b style="color:${col}">${sc}</b><small>${esc(r.total ? tx('sheet.grade') : tx('sheet.average'))}</small></div>`
    : a ? `<div class="st"><b class="${a.absent >= 3 ? 'bad' : ''}">${a.absent}</b><small>${esc(tx('sheet.absences'))}${a.late ? ' · ' + esc(tx('sheet.late', { n: a.late })) : ''}</small></div>`
    : `<div class="st"><span class="ng">${esc(tx('grades.notGraded'))}</span><small>${esc(tx('sheet.score'))}</small></div>`;
  return `<div class="cdown">
    <div class="st">${ring(r.attPct, 44, 5, col, r.attPct == null ? null : Math.round(r.attPct) + '<small>%</small>')}<small>${esc(tx('sheet.attendance'))}</small></div>
    ${t2}<div class="st"><b>${r.done}<span class="of">/${r.asg.length}</span></b><small>${esc(tx('sheet.submitted'))}</small></div></div>`;
}
function classSheet(id) {
  const d = D(); const c = d.tt.find(x => x.id === id); if (!c) return;
  const col = d.C.color(c.name); const r = d.perf.rows.find(x => d.C.find(c.name) && x.key === d.C.find(c.name).k);
  const sessions = d.tt.filter(x => L.norm(x.name) === L.norm(c.name)).map(x => dowShort(x.dk) + ' ' + fmtMin(x.s)).join(', ');
  const nextDl = d.dl.find(x => x.l.ms > 0 && d.C.find(x.course) === d.C.find(c.name));
  const kv = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  openSheet(`<div class="sh-hero" style="--c:${col}"><div class="k">${dowShort(c.dk)} · ${fmtMin(c.s)}–${fmtMin(c.e)}</div><h3>${esc(c.name)}</h3><p>${esc(roomText(c.room))}</p></div>
  ${r ? statTiles(r, col) : ''}
  <div class="kvs">${kv(tx('sheet.professor'), c.professor)}${kv(tx('sheet.credits'), c.credits)}${kv(tx('sheet.sessions'), sessions)}${kv(tx('sheet.nextDeadline'), nextDl ? nextDl.title + ' · ' + fmtLeft(nextDl.l) : '')}</div>
  <div class="btnrow sheet-actions"><button class="btn" data-mail="${esc(c.name)}">${I.mail}${esc(tx('sheet.email'))}</button><button class="btn ghost" data-asgc="${esc(r ? r.key : L.norm(c.name))}">${I.doc}${esc(tx('sheet.assignments'))}</button><button class="btn ghost" data-matcourse="${esc(c.name)}">${I.clip}${esc(tx('materials.title'))}</button>${r ? `<button class="btn ghost" data-course="${esc(r.key)}">${esc(tx('sheet.performance'))}</button>` : ''}</div>`);
}
function courseSheet(key) {
  const r = D().perf.rows.find(x => x.key === key); if (!r) return;
  openSheet(`<div class="sh-hero" style="--c:${r.color}"><div class="k">${esc(tx('sheet.coursePerformance'))}</div><h3>${esc(r.name)}</h3><p>${esc([r.professor, r.credits ? tx('grades.credits', { n: r.credits }) : ''].filter(Boolean).join(' · '))}</p></div>
  ${statTiles(r, r.color)}
  ${r.risk.length ? `<div class="flags" style="margin-top:12px">${r.risk.map(x => `<span class="flag r">⚠ ${esc(riskText(x))}</span>`).join('')}</div>` : ''}
  <button class="btn full" style="margin-top:16px" data-mail="${esc(r.name)}">${esc(tx('sheet.emailProfessor'))}</button><button class="btn ghost full" style="margin-top:8px" data-matcourse="${esc(r.name)}">${I.clip}${esc(tx('materials.title'))}</button><div class="sec-h" style="margin-top:20px"><h2>${esc(tx('sheet.scores'))}</h2></div>${r.grades.length ? `<div class="glass rows">${r.grades.map(g => `<div class="row"><div class="bd"><div class="t">${esc(g.title)}</div>${g.sc && g.sc.pct != null ? `<div class="meter" style="--c:${r.color}"><i style="width:${g.sc.pct}%"></i></div>` : ''}</div><div class="grade" style="font-size:17px">${esc(g.score)}</div></div>`).join('')}</div>` : `<p class="muted">${esc(tx('sheet.noScores'))}</p>`}
  <div class="sec-h" style="margin-top:20px"><h2>${esc(tx('sheet.assignments'))}</h2></div>${r.asg.length ? `<div class="glass rows">${r.asg.map(a => `<div class="row"><div class="bd"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.due || '')}</div></div><span class="badge ${a.sub ? 'ok' : a.missing ? 'over' : 'warm'}">${esc(a.sub ? tx('asg.submitted') : a.missing ? tx('sheet.missing') : tx('sheet.open'))}</span></div>`).join('')}</div>` : `<p class="muted">${esc(tx('sheet.noAssignments'))}</p>`}`);
}
function syncSheet() {
  const s = syncState(); const busy = ['requested', 'running', 'eclass_loading'].includes(s.ps.status);
  openSheet(`<div class="sh-hero"><div class="k">${esc(tx('sync.portalEclass'))}</div><h3>${esc(s.txt)}</h3><p>${esc(tx('sync.lastSynced'))} ${esc(ago(s.ps.lastSynced))}${s.ps.message ? ' · ' + esc(s.ps.message) : ''}</p></div>
  ${s.steps ? `<div class="sync-slot">${syncProgressHtml(s, true)}</div>` : ''}
  <button class="btn full" style="margin-top:20px" data-act="sync" ${busy ? 'disabled' : ''}>${esc(busy ? tx('sync.requested') : tx('sync.syncNow'))}</button>`);
}

// ---------- confetti ----------
function confetti() {
  if (S.celebrated || matchMedia('(prefers-reduced-motion: reduce)').matches) return; S.celebrated = true; hap('ok');
  const cv = $('#confetti'), x = cv.getContext('2d'); const W = cv.width = innerWidth * devicePixelRatio, H = cv.height = innerHeight * devicePixelRatio;
  const cols = ['#3DF5C4', '#4C8DFF', '#FF5FA2', '#7B3FE4', '#FFB547'];
  const ps = Array.from({ length: 90 }, () => ({ x: W * (.2 + Math.random() * .6), y: H * .12, vx: (Math.random() - .5) * 18, vy: -Math.random() * 14 - 2, s: (Math.random() * 6 + 4) * devicePixelRatio, c: cols[Math.random() * 5 | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .4 }));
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
  const vfn = VIEWS[S.view] || (SUBS && SUBS[S.view]) || (typeof SUBS_EXTRA !== 'undefined' && SUBS_EXTRA[S.view]);
  let html = '';
  try { html = vfn ? vfn() : ''; }
  catch (e) {
    try { console.error(e); } catch {}
    html = `<div class="stack"><div class="card empty-card"><div class="h3">${esc(tx('home.renderError'))}</div><p>${esc(tx('home.renderErrorHint'))}</p><button class="btn full" data-act="refreshdata">${esc(tx('home.refresh'))}</button></div></div>`;
  }
  try {
    view.innerHTML = html;
    syncNavLabels();
    if (key !== lastView) { track(S.sub || S.view); view.style.animation = 'none'; void view.offsetWidth; view.style.animation = ''; lastView = key; }
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
    moveNavPill(); animateRings(view);
    const nb = $('#navBadge'); const n = S.data ? notices().filter(isNew).length : 0; nb.textContent = n > 99 ? '99+' : n; nb.classList.toggle('show', n > 0 && S.view !== 'updates');
    if (focus != null) { const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(focus, focus); } }
    if (S.data && view.querySelector('[data-confetti]')) setTimeout(confetti, 350);
    updateBack();
    bindWhatsNew();
  } catch (e) { try { console.error(e); } catch {} }
}
function pageScroller() {
  const app = $('#app'), nav = $('#nav');
  if (!app || !nav || nav.style.display === 'none') return null;
  const oy = getComputedStyle(app).overflowY;
  return (oy === 'auto' || oy === 'scroll') ? app : null;
}
function scrollPageTop(behavior) {
  const el = pageScroller();
  if (el) el.scrollTo({ top: 0, behavior: behavior || 'auto' });
  else scrollTo({ top: 0, behavior: behavior || 'auto' });
}
function go(v, sub = null) { if (S.view === v && S.sub === sub) return; hap('sel'); S.view = v; S.sub = sub; S.q = ''; render(); scrollPageTop('smooth'); }

// ---------- data ----------
// e-class loads in small server steps (free plan request limits): keep calling continue until done
let contRun = false;
async function runContinue() { if (contRun) return; contRun = true; let r = {}, noFlow = false;
  try { for (let i = 0; i < 20; i++) {
      try { r = await api('/api/sync/continue', {}, { timeout: 18000 }); }
      catch (e) { if (e && e.timeout) { await new Promise(x => setTimeout(x, 1500)); continue; } throw e; }
      if (r.privateSync && S.data) { S.data.state.privateSync = r.privateSync; render(); }
      if (i === 0 && r.done && r.status === 'eclass_loading') { noFlow = true; break; } // server has no flow to resume
      if (!r.continue) break;
      if (r.busy) await new Promise(x => setTimeout(x, 2500));
    }
    if (noFlow) return { noFlow: true };
    if (r.done && r.status === 'ok') { toast(tx('toast.eclassSynced')); hap('ok'); }
    else if (r.done) { toast((r.privateSync && r.privateSync.message) || tx('toast.eclassStopped')); hap('error'); } else if (r.again) { toast(tx('toast.codeNext')); } else if (r.ok === false) { toast((r.privateSync && r.privateSync.message) || tx('toast.eclassStopped')); hap('error'); }
  } catch { toast(tx('toast.eclassStillLoading')); } finally { contRun = false; } await load(); return { noFlow: false }; }
async function load(trigger) {
  S.loading = true; render();
  try {
    if (trigger) {
      api('/api/check', { force: trigger === 'force' }).then(r => { if (r && !r.throttled && r.added) setTimeout(() => load(false), 6000); }).catch(() => {});
    }
    let d;
    if (S.feedPre) { const pre = S.feedPre; S.feedPre = null; d = await pre; if (!d) d = await api('/api/feed'); } // the startup prefetch failed: normal error handling applies
    else d = await api('/api/feed');
    d._v = Date.now(); maybeSwitchStudent(d.me && d.me.studentId); S.data = d; if (d.invite) S.invite = { ...S.invite, ...d.invite }; S.err = DEMO && Q.has('fail') ? 'network timeout (fetch /api/feed took longer than 10 s)' : null;
    const ps = d.state.privateSync || {}; const stale = !ps.lastSynced || Date.now() - new Date(ps.lastSynced) > 30 * 6e4;
    trackSyncPill(ps);
    if (ps.status === 'eclass_loading' && !contRun) setTimeout(runContinue, 300);
    if (trigger && stale && !['requested', 'running', 'eclass_loading'].includes(ps.status)) api('/api/sync', {}).then(r => { if (r && r.privateSync) { S.data.state.privateSync = r.privateSync; trackSyncPill(r.privateSync); render(); } }).catch(() => {});
    if (trigger === 'force') hap('ok');
  } catch (e) {
    if (e.status === 403) { gate(e.why); return; }
    if (e.status === 401) return;
    S.err = e.message; hap('error');
  } finally { S.loading = false; }
  if ($('#nav').style.display !== 'none') render();
  const op = Q.get('open'); if (op && S.data && !S.opened) { S.opened = 1; const [k, v] = op.split(':'); if (k === 'cls') classSheet(v === 'next' && D().next ? D().next.id : (v || (D().tt[0] || {}).id)); if (k === 'invite-qr') qrSheet(); if (k === 'course') courseSheet(v || (D().perf.rows.find(r => r.asg.length) || {}).key);    if (k === 'mail') compose({ course: (D().tt[0] || {}).name }); if (k === 'privacy') openSheet(privacyHtml()); if (k === 'delete') deleteSheet();
    if (k === 'item') { const list = notices(); const it = v === 'tr' ? (list.find(isTranslated) || list[0]) : v === 'raw' ? (list.find(x => x && x.type === 'notice' && !isTranslated(x)) || list[0]) : list[0]; if (it) itemSheet(it); } if (k === 'refresh') showRefreshPreset(v || Q.get('rs') || 'busy'); }
  if (Q.get('asg') && S.data && !S.asgId) { const A = asgs(); const a = A.find(x => x.todo && x.it.desc) || A.find(x => x.todo) || A[0]; if (a) { S.asgId = a.key; if (Q.get('orig')) S.asgOrig = true; if (['assignment', 'submit'].includes(Q.get('tab'))) S.sub = Q.get('tab');
    if (S.sub === 'submit') { S.sm = { for: a.key, step: Q.get('step') || 'form', files: Q.get('files') ? [{ name: 'Midterm_report_final_v3_AliMuhammad.pdf', size: 2411724, type: 'application/pdf' }, { name: 'IMG_20261103_scan.jpg', size: 846233, type: 'image/jpeg' }] : [], text: Q.get('files') ? 'Answers for questions 1-4 are in the PDF. Question 5 is below.' : '', comment: '' }; } render(); } }
}
// ---------- sign-in, consent, e-class connect, account ----------
const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const CONSENT_V = '2026-11-17';
const kclock = iso => { const d = Date.parse(iso || ''); return isNaN(d) ? '' : tdate(d, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }); };
const kday = iso => { const d = Date.parse(iso || ''); return isNaN(d) ? '' : tdate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }); };

function privacyHtml() {
  return `<div class="sh-hero" style="--c:#7B3FE4"><div class="k">${esc(tx('privacy.version', { version: CONSENT_V }))}</div>
    <div style="display:flex;align-items:center;gap:12px;margin:8px 0 12px">${brandMark()}${illo('locked', 64)}</div>
    <h3>${esc(tx('privacy.whatTitle'))}</h3><p>${esc(unofficial())}</p></div>
  <div class="pn">
    <p>${esc(tx('privacy.p1'))}</p>
    <p>${esc(tx('privacy.p2'))}</p>
    <h4>${esc(tx('privacy.storeTitle'))}</h4><p>${esc(tx('privacy.storeBody'))}</p>
    <h4>${esc(tx('privacy.neverTitle'))}</h4><p>${esc(tx('privacy.neverBody'))}</p>
    <h4>${esc(tx('privacy.keepTitle'))}</h4><p class="strong">${esc(tx('privacy.keepBody'))}</p>
    <h4>${esc(tx('privacy.thirdTitle'))}</h4><p class="strong">${esc(tx('privacy.thirdBody'))}</p>
    <h4>${esc(tx('privacy.fpTitle'))}</h4><p>${esc(tx('privacy.fpBody'))}</p>
    <h4>${esc(tx('privacy.whyTitle'))}</h4><p>${esc(tx('privacy.whyBody'))}</p>
    <h4>${esc(tx('privacy.whereTitle'))}</h4><p>${esc(tx('privacy.whereBody'))}</p>
    <h4>${esc(tx('privacy.controlsTitle'))}</h4><p>${esc(tx('privacy.controlsBody'))}</p>
    <h4>${esc(tx('privacy.rightsTitle'))}</h4><p>${esc(tx('privacy.rightsBody'))}</p>
    <h4>${esc(tx('privacy.contactTitle'))}</h4><p>${esc(tx('privacy.contactBody', { handle: botHandle() }))}</p>
  </div>`;
}

function langSwitchHtml() {
  const cur = currentLang();
  return `<div class="lang-switch" role="tablist" aria-label="${esc(tx('common.language'))}">` +
    [['en','common.english'],['uz','common.uzbek'],['ru','common.russian']].map(([c,k]) =>
      `<button type="button" data-langapp="${c}" class="${cur === c ? 'on' : ''}">${esc(tx(k))}</button>`).join('') +
    `</div>`;
}
function themeSwitchHtml() {
  const cur = themePref();
  const opts = [['auto', 'settings.themeAuto', ''], ['light', 'settings.themeDay', 'sun'], ['dark', 'settings.themeNight', 'moon']];
  return `<div class="theme-switch lang-switch" role="radiogroup" aria-label="${esc(tx('settings.theme'))}">` +
    opts.map(([id, key, icon]) => `<button type="button" role="radio" data-themepref="${id}" class="${cur === id ? 'on' : ''}" aria-checked="${cur === id ? 'true' : 'false'}">${icon ? ico(icon, 16) : ''}<span>${esc(tx(key))}</span></button>`).join('') +
    `</div>`;
}

// ---- anonymous screen counter (no ids, no personal data): buffered, flushed as ONE batched POST ----
const meter = L.makeMeter(counts => DEMO ? Promise.resolve() : fetch('/api/metric', { method: 'POST', keepalive: true, headers: { 'x-init-data': initData, 'content-type': 'application/json' }, body: JSON.stringify({ counts }) }).then(r => { if (!r.ok) throw new Error('metric ' + r.status); }));
const track = (screen, o) => { try { if (initData || DEMO) meter.track(screen, o); } catch {} };
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') meter.flush(); });
addEventListener('pagehide', () => meter.flush());
const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function pickerRowsHtml(list, waiting) {
  if (!list.length) return `<div class="card empty-card">${illo('school', 72)}<p>${esc(tx('picker.empty'))}</p></div>`;
  const by = {}; for (const u of list) (by[u.region] = by[u.region] || []).push(u);
  return uniRegions().filter(r => by[r] && by[r].length).map(r => `<section class="uni-group"><h3>${esc(tx('region.' + r))}</h3>${by[r].map(u => {
    const wait = waiting.has(u.id); const lbl = wait ? tx('picker.onWaitlist') : tx('picker.joinWaitlist');
    return `<div class="uni-row" role="listitem"><span class="uni-ic">${ico('buildings', 22)}</span>
      <div class="main"><div class="t">${esc(u.nameEn)}</div><div class="s">${esc(u.nameKo)} · ${esc(tx('picker.notSupported'))}</div>
      <span class="uni-actions"><button type="button" class="notify${wait ? ' done' : ''}" data-notifyuni="${esc(u.id)}" ${wait ? 'aria-disabled="true"' : ''}>${ico(wait ? 'check' : 'bell', 16)}<span class="notify-lbl">${esc(lbl)}</span></button></span></div></div>`;
  }).join('')}</section>`).join('');
}

function showPicker(note) {
  $('#nav').style.display = 'none'; clearInterval(lockTick.h); clearInterval(startConnectTimer.h); closeSheet();
  if (tg && tg.BackButton) tg.BackButton.hide();
  const P = S.picker = S.picker || { q: '', other: false };
  const m = L.pickerModel(uniCatalog(), P.q);
  if (!m.primary) P.other = true; // nothing supported in the catalog: only the honest list makes sense
  const waiting = new Set((S.me && S.me.waitlist) || []);
  if (!P.viewed) { P.viewed = true; track('picker_view'); }
  const head = `<div class="picker-head">${brandMark()}${langSwitchHtml()}</div>${note ? `<div class="lg-note">${esc(note)}</div>` : ''}`;
  if (!P.other) {
    const pulse = !P.pulsed; P.pulsed = true;
    view.innerHTML = `<div class="picker picker-first in">${head}
      <div class="picker-hero-copy"><h1>${esc(tx('picker.heroTitle'))}</h1><p>${esc(tx('picker.heroSub'))}</p></div>
      <button type="button" class="uni-hero${pulse ? ' pulse' : ''}" data-pickuni="${esc(m.primary.id)}" data-primary="1">
        <span class="uni-hero-ic">${illo('school', 72)}</span>
        <span class="uni-hero-main"><span class="uni-hero-name">${esc(m.primary.nameEn)}</span><span class="uni-hero-ko">${esc(m.primary.nameKo)} · ${esc(tx('region.' + m.primary.region))}</span></span>
        <span class="uni-hero-go"><span class="uni-hero-cta">${esc(tx('picker.continueCta'))}</span>${ico('caret-right', 20)}</span>
        <span class="uni-hero-check" aria-hidden="true">${I.check}</span>
      </button>
      <button type="button" class="link picker-other" data-act="pickother">${esc(tx('picker.otherLink'))}</button>
    </div>`;
  } else {
    view.innerHTML = `<div class="picker in">${head}
      <div class="picker-hero-copy"><h1>${esc(tx('picker.otherTitle'))}</h1><p class="picker-honest">${esc(tx('picker.otherNote'))}</p></div>
      <label class="picker-search">${ico('search', 20)}<input id="uniQ" type="search" value="${esc(P.q || '')}" placeholder="${esc(tx('picker.search'))}" aria-label="${esc(tx('picker.search'))}"></label>
      <div id="uniList" role="list">${pickerRowsHtml(m.found, waiting)}</div>
      ${m.primary ? `<button type="button" class="link picker-other" data-act="pickback">${esc(tx('picker.backToKs'))}</button>` : ''}
    </div>`;
    const inp = document.getElementById('uniQ');
    // Update only the list while typing: re-rendering the whole screen used to drop focus and close the keyboard after every key.
    if (inp) inp.addEventListener('input', e => {
      P.q = e.target.value; clearTimeout(P.t);
      P.t = setTimeout(() => { const el = document.getElementById('uniList'); if (!el) return; if (P.q.trim() && !P.searched) { P.searched = true; track('picker_search', { force: true }); } el.innerHTML = pickerRowsHtml(L.pickerModel(uniCatalog(), P.q).found, new Set((S.me && S.me.waitlist) || [])); }, 140);
    });
  }
  scrollTo({ top: 0 });
}
function pickerOther(on) {
  S.picker = S.picker || { q: '' }; S.picker.other = on; S.picker.token = (S.picker.token || 0) + 1; S.picker.q = ''; S.picker.picking = false;
  hap('sel'); if (on) track('picker_other', { force: true });
  showPicker();
}
// One tap on the school card: check + haptic, then slide into the next screen. Only transform/opacity, <300ms,
// CSS animations are switched off by the global reduced-motion rule, and the timers collapse to 0 here. Nothing is ever disabled.
async function pickPrimary(btn) {
  const P = S.picker = S.picker || { q: '' }; if (P.picking) return; P.picking = true; const tok = P.token = (P.token || 0) + 1;
  btn.classList.add('picked'); hap('ok');
  const anim = reducedMotion() ? 0 : 280; // long enough for the ~250ms check draw
  const started = Date.now();
  const r = await chooseUniversity(btn.dataset.pickuni, { silent: true, beforeNext: async () => {
    const wait = Math.max(0, anim - (Date.now() - started)); if (wait) await new Promise(x => setTimeout(x, wait));
    if (P.token !== tok) return false; // user tapped "another school" meanwhile: do not yank them away
    const root = document.querySelector('.picker'); if (root && anim) root.classList.add('leaving');
    if (anim) await new Promise(x => setTimeout(x, 160));
    if (P.token !== tok) return false;
    view.classList.toggle('slide-in', !!anim); if (anim) setTimeout(() => view.classList.remove('slide-in'), 320);
    return true;
  } });
  P.picking = false;
  if (!r) { btn.classList.remove('picked'); const root = document.querySelector('.picker'); if (root) root.classList.remove('leaving'); }
}

function showConsent(note) {
  track('consent');
  $('#nav').style.display = 'none'; clearInterval(lockTick.h); clearInterval(startConnectTimer.h); closeSheet();
  if (tg && tg.BackButton) tg.BackButton.hide();
  S.consent = { agree: false, age: false, version: (S.me && S.me.consentVersion) || CONSENT_V };
  const card = (ci, title, body) => `<div class="c-card in"><span class="ci">${ci}</span><b>${title}</b><p>${body}</p></div>`;
  view.innerHTML = `<div class="consent in"><div class="lg-orb a"></div><div class="lg-orb b"></div>
    <div class="c-top"><span class="badge-un">${esc(tx('consent.unofficialBadge'))}</span>${brandMark()}
      ${illo('locked', 72)}
      <h1>${esc(tx('consent.title'))}</h1>
      <p>${esc(tx('consent.lead'))}</p></div>
    <div class="c-cards">
      ${card(ico('lock-key', 22), esc(tx('consent.storeTitle')), esc(tx('consent.storeBody')))}
      ${card(ico('sparkle', 22), esc(tx('consent.whyTitle')), esc(tx('consent.whyBody')))}
      ${card(ico('shield', 22), esc(tx('consent.safeTitle')), esc(tx('consent.safeBody')))}
      ${card(ico('sliders', 22), esc(tx('consent.controlsTitle')), esc(tx('consent.controlsBody')))}
      <p class="c-strong">${esc(tx('consent.keepBody'))}</p>
      <p class="c-strong">${esc(tx('consent.thirdBody'))}</p>
    </div>
    <div class="glass c-agree">
      ${note ? `<div class="lg-note">${esc(note)}</div>` : ''}
      <label class="c-check"><input type="checkbox" id="ckAgree"><span class="box">${I.check}</span><span>${esc(tx('consent.agreePrefix'))} <button type="button" class="link" data-act="consentnotice">${esc(tx('consent.privacyNotice'))}</button>.</span></label>
      <label class="c-check"><input type="checkbox" id="ckAge"><span class="box">${I.check}</span><span>${esc(tx('consent.agePipa'))}</span></label>
      <button class="btn full" id="ckGo" data-act="consentagree" disabled>${esc(tx('consent.agree'))}</button>
      <p class="c-foot">${esc(unofficial())}</p>
    </div></div>`;
  scrollTo({ top: 0 });
}


async function chooseUniversity(id, o = {}) {
  try {
    const r = await api('/api/university', { id });
    if (r && r.ok) {
      S.me = S.me || {}; S.me.university = r.university;
      track('picker_pick', { force: true });
      if (!o.silent) hap('ok');
      if (o.beforeNext && (await o.beforeNext()) === false) return true;
      S.picker = null;
      if (!S.me.consent) showConsent();
      else if (!Sess.t) showLogin();
      else { $('#nav').style.display = ''; render(); }
      return true;
    } else if (r && (r.error === 'not_ready' || r.error === 'already_ready')) {
      await notifyUniversity(id);
    } else { toast(tx('errors.universityNotReady')); hap('error'); }
  } catch (e) {
    if (e && e.body && e.body.error === 'not_ready') { await notifyUniversity(id); return false; }
    toast((e.body && e.body.message) || tx('errors.universityNotReady')); hap('error');
  }
  return false;
}
async function notifyUniversity(id) {
  try {
    const r = await api('/api/university/notify', { id });
    if (r && r.ok) {
      S.me = S.me || {}; S.me.waitlist = Array.from(new Set([...(S.me.waitlist || []), id]));
      const school = ((uniCatalog().find(u => u.id === id) || {}).nameEn) || id;
      hap('ok'); toast(tx('picker.notified', { school })); track('picker_waitlist', { force: true });
      if (document.querySelector('.picker')) showPicker();
    } else toast(tx('errors.universityNotReady'));
  } catch (e) { toast(tx('common.error')); hap('error'); }
}
async function chooseLang(lang) {
  setAppLang(lang);
  hap('sel');
  try { const r = await api('/api/lang', { lang }); if (S.me) S.me.lang = (r && r.lang) || lang; } catch {}
  if (document.querySelector('.picker')) showPicker();
  else if (document.querySelector('.consent')) showConsent();
  else if (document.querySelector('.login')) showLogin();
  else if (document.querySelector('.connect')) connectRender();
  else if (document.querySelector('.gate')) gate();
  else render();
}

function updateConsentBtn() { const b = $('#ckGo'); if (b) b.disabled = !(S.consent && S.consent.agree && S.consent.age); }
async function acceptConsent() {
  if (!(S.consent && S.consent.agree && S.consent.age)) return;
  const b = $('#ckGo'); if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>' + esc(tx('consent.saving')); }
  try { await api('/api/consent', { accept: true, version: S.consent.version }); if (S.me) S.me.consent = true; hap('ok'); showLogin(); }
  catch (e) { hap('error'); toast(tx('consent.saveFailed')); if (b) { b.disabled = false; b.textContent = tx('consent.agree'); } }
}

// ---- sign-in ----
function showLogin(why, msg) {
  track('login');
  S.login = S.login || { keep: false }; // opt-in: the password is never saved unless the student turns it on
  if (Q.get('lock')) S.login.lockUntil = Date.now() + (+Q.get('lock') || 900) * 1000;
  $('#nav').style.display = 'none'; closeSheet(); if (tg && tg.BackButton) tg.BackButton.hide();
  const note = msg || (why === 'session expired' ? tx('login.sessionEnded') : why === 'signed out' ? tx('login.signedOut') : why === 'login_blocked' ? tx('login.blocked', { school: schoolName() }) : '');
  const keep = !!S.login.keep;
  view.innerHTML = `<div class="login in"><div class="lg-orb a"></div><div class="lg-orb b"></div>
    <div class="lg-top"><span class="badge-un">${esc(tx('login.unofficialBadge'))}</span>${brandMark()}
      <h1>${esc(tx('login.title'))}<br><span class="grad">${esc(tx('login.withPortal', { school: schoolName() }))}</span> ${esc(tx('login.accountWord'))}</h1>
      <p>${esc(tx('login.lead'))}</p></div>
    <form class="glass lg-card" id="lgForm" autocomplete="on" novalidate>
      ${note ? `<div class="lg-note">${esc(note)}</div>` : ''}
      <div class="lg-f"><label for="lgId">${esc(tx('login.studentId'))}</label><div class="lg-in"><input id="lgId" name="username" inputmode="text" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="a20xxxxxxx" value="${esc(S.login.id || '')}" required></div></div>
      <div class="lg-f"><label for="lgPw">${esc(tx('login.password'))}</label><div class="lg-in"><input id="lgPw" name="password" type="password" autocomplete="current-password" placeholder="${esc(tx('login.placeholderPw'))}" required><button type="button" class="lg-eye" data-act="pweye" aria-label="${esc(tx('login.showPw'))}" aria-pressed="false">${EYE}</button></div></div>
      <button type="button" class="lg-how" data-act="passwordhow">${esc(tx('login.passwordHow'))}</button>
      <button type="button" class="lg-switch" data-act="keeptoggle" role="switch" aria-checked="${keep}"><span class="sw ${keep ? 'on' : ''}"></span><span class="lks"><b>${esc(tx('login.stay'))}</b><small>${esc(keep ? tx('login.stayOn') : tx('login.stayOff'))}</small></span></button>
      <div class="lg-steps" id="lgSteps" aria-live="polite">${[tx('login.stepConnecting'), tx('login.stepSigning'), tx('login.stepLoading'), tx('login.stepDone')].map((s, i) => `<div class="lgs" data-step="${i}"><i></i><span>${s}</span></div>`).join('')}</div>
      <div class="lg-err" id="lgErr" role="alert" aria-live="assertive"></div>
      <button class="btn full lg-go" id="lgGo" type="submit">${esc(tx('login.submit'))}</button>
    </form>
    <p class="lg-policy">${esc(tx('login.policy', { school: schoolName() }))} <button type="button" class="link" data-open="https://portal.ks.ac.kr/user/login.do">${esc(tx('login.resetLink', { host: 'portal.ks.ac.kr' }))} ↗</button></p>
    <p class="lg-foot">${ico('lock-key', 20)}<span>${esc(tx('login.foot', { school: schoolName() }))}</span></p></div>`;
  const f = $('#lgForm'); f.addEventListener('submit', e => { e.preventDefault(); doLogin(); });
  if (S.login.lockUntil > Date.now()) lockTick();
  setTimeout(() => { const i = $(S.login.id ? '#lgPw' : '#lgId'); if (i && !Q.has('shot')) i.focus(); }, 350);
}
function formatLockClock(ms) { const s = Math.max(0, ms); return `${Math.floor(s / 6e4)}:${String(Math.floor((s % 6e4) / 1e3)).padStart(2, '0')}`; }
async function waitForLoginBusy(until) {
  const b = $('#lgGo'), er = $('#lgErr');
  S.login.lockUntil = until || (Date.now() + 90e3);
  clearInterval(lockTick.h);
  let done = false;
  const tick = () => {
    if (done || !b) return;
    const left = (S.login.lockUntil || 0) - Date.now();
    if (left <= 0) {
      done = true; clearInterval(lockTick.h);
      b.disabled = false; b.textContent = tx('login.submit');
      if (er) er.textContent = tx('login.trySignInAgain');
      return;
    }
    const clock = formatLockClock(left);
    b.disabled = true; b.textContent = tx('login.tryAgainIn', { time: clock });
    if (er) er.textContent = tx('login.alreadyRunningWait', { time: clock });
  };
  tick(); lockTick.h = setInterval(tick, 1000);
  while (!done && Date.now() < (S.login.lockUntil || 0)) {
    await new Promise(r => setTimeout(r, 2000));
    if (done) return;
    let st = null;
    try { st = await api('/api/login/status', undefined, { timeout: 8000 }); } catch { st = null; }
    if (st && st.busy) {
      const next = Date.parse(st.retryAt);
      if (next && next > Date.now()) S.login.lockUntil = next;
      tick(); continue;
    }
    if (st && !st.busy) {
      done = true; clearInterval(lockTick.h);
      b.disabled = false; b.textContent = tx('login.submit');
      if (er) er.textContent = tx('login.trySignInAgain');
      return;
    }
  }
  if (!done) tick();
}
function lockTick() {
  clearInterval(lockTick.h); const b = $('#lgGo'), er = $('#lgErr');
  const t = () => {
    const ms = (S.login.lockUntil || 0) - Date.now(); if (!b) return;
    if (ms <= 0) { clearInterval(lockTick.h); b.disabled = false; b.textContent = tx('login.submit'); if (er) er.textContent = ''; return; }
    const clock = formatLockClock(ms);
    b.disabled = true; b.textContent = tx('login.tryAgainIn', { time: clock });
    if (er) er.textContent = tx('login.pausedTitle', { school: schoolName() });
  };
  t(); lockTick.h = setInterval(t, 1000);
}
async function doLogin() {
  const id = ($('#lgId').value || '').trim(), pwEl = $('#lgPw'), pw = pwEl.value, keep = !!S.login.keep, er = $('#lgErr'), b = $('#lgGo');
  S.login.id = id;
  S.userSync = true; // first sign-in may show the full step overlay
  er.textContent = '';
  if (!id || !pw) { er.textContent = !id ? tx('login.enterId') : tx('login.enterPw'); hap('error'); $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); return; }
  b.disabled = true; b.innerHTML = '<span class="spin2"></span>' + esc(tx('login.signingIn'));
  const steps = [...document.querySelectorAll('#lgSteps .lgs')];
  const setStep = n => steps.forEach((el, i) => { el.classList.toggle('on', i === n); el.classList.toggle('done', i < n); });
  const stepsEl = $('#lgSteps'); if (stepsEl) stepsEl.style.display = 'flex';
  setStep(0); const t1 = setTimeout(() => setStep(1), 450); const t2 = setTimeout(() => setStep(2), 1200);
  try {
    const r = await api('/api/login', { id, password: pw, keep });
    clearTimeout(t1); clearTimeout(t2); setStep(3);
    pwEl.value = '';
    S.data = null; S.acct = null; S.contacts = null;
    Sess.save(r.token, r.exp); AppLock.mark(); hap('ok'); S.login.lockUntil = 0; $('#nav').style.display = '';
    if (r.me && r.me.studentId) rememberSid(r.me.studentId);
    await load(true);
    if (r.invitePrompt) maybeInvitePrompt(true);
    if (r.eclass && r.eclass.connected === false) showConnect();
  } catch (e) {
    clearTimeout(t1); clearTimeout(t2); setStep(-1); if (stepsEl) stepsEl.style.display = 'none';
    hap('error'); S.userSync = false;
    const j = e.body || {};
    if (e.status === 428 || j.error === 'consent_required') { pwEl.value = ''; showConsent(tx('login.needConsent')); return; }
    if (j.error === 'university_not_ready') { pwEl.value = ''; showPicker(tx('login.notReady')); return; }
    if (j.hard) {
      pwEl.value = ''; b.disabled = false; b.textContent = tx('login.submit');
      er.textContent = tx('login.hardStop');
      $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); return;
    }
    if (j.error === 'sid_limit') { pwEl.value = ''; b.disabled = false; b.textContent = tx('login.submit'); er.textContent = tx('login.sidLimit'); return; }
    if (j.rateLimited) {
      // Global portal cap: the server refused before any portal request. Not a wrong password, no strike.
      pwEl.value = '';
      const until = Date.now() + Math.max(1, j.retryAfter || 60) * 1000;
      er.textContent = tx('login.manySigningIn');
      b.disabled = true; b.textContent = tx('login.tryAgainIn', { time: formatLockClock(until - Date.now()) });
      clearInterval(lockTick.h);
      lockTick.h = setInterval(() => {
        const ms = until - Date.now();
        if (ms <= 0) { clearInterval(lockTick.h); b.disabled = false; b.textContent = tx('login.submit'); er.textContent = ''; return; }
        b.textContent = tx('login.tryAgainIn', { time: formatLockClock(ms) });
      }, 1000);
      S.userSync = false; return;
    }
    if (e.status === 429 || j.error === 'locked') { pwEl.value = ''; S.login.lockUntil = Date.parse(j.retryAt) || Date.now() + 15 * 6e4; lockTick(); return; }
    if (j.error === 'wrong') {
      pwEl.value = '';
      S.login.lockUntil = Date.parse(j.retryAt) || 0;
      er.textContent = tx('login.wrong');
      if (S.login.lockUntil > Date.now()) lockTick();
      else { b.disabled = false; b.textContent = tx('login.submit'); if (j.attemptsLeft != null) er.textContent += ' ' + tx('login.wrongLeft', { n: j.attemptsLeft }); }
    }
    else if (j.error === 'busy' || e.timeout) {
      // Keep the password so one retry is enough. Never re-POST automatically — poll until the lock lifts.
      if (e.timeout && er) er.textContent = tx('login.stillSigningIn');
      await waitForLoginBusy(Date.parse(j.retryAt) || Date.now() + 90e3);
      return;
    }
    else if (j.error === 'not_configured') { pwEl.value = ''; b.disabled = false; b.textContent = tx('login.submit'); er.textContent = tx('login.notConfigured'); }
    else if (j.error === 'portal_unavailable') {
      pwEl.value = ''; b.disabled = false; b.textContent = tx('login.submit');
      const map = { sso: 'login.portalSso', down: 'login.portalDown', rejected: 'login.wrong', duplicate: 'login.portalDuplicate', menu: 'login.portalMenu' };
      er.textContent = tx(map[j.reason] || 'login.portalFailed');
    }
    else if (e.status === 403) { pwEl.value = ''; gate(e.why); return; }
    else { pwEl.value = ''; b.disabled = false; b.textContent = tx('login.submit'); er.textContent = tx('login.unreachable'); }
    $('#lgForm').classList.remove('shake'); void $('#lgForm').offsetWidth; $('#lgForm').classList.add('shake'); pwEl.focus();
  }
}
const sessInfo = () => { const m = /^v1\.\d+\.(\d+)\./.exec(Sess.t || ''); return m ? tx('common.sessionEnds', { when: tdate(new Date(+m[1]), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : tx('common.signedInDevice'); };
async function signOut() { hap('medium'); try { await api('/api/logout', {}); } catch { } Sess.clear(); AppLock.clear(); S.feedPre = null; clearClientCaches(); showLogin('signed out'); }

// ---- e-class one-time connect ----
const expiryClock = ms => `${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1e3)).padStart(2, '0')}`;
function paintRequestRing(el, ms) {
  if (!el || !L.requestRingShown) return;
  const shown = L.requestRingShown(ms, 590e3);
  const gap = Math.round((100 - shown) * 10) / 10;
  el.setAttribute('pathLength', '100');
  el.setAttribute('stroke-dasharray', shown + ' ' + gap);
  el.setAttribute('stroke-dashoffset', '0');
  el.style.strokeDasharray = '';
  el.style.strokeDashoffset = '';
}
const expiryLabel = iso => { const ms = Date.parse(iso || '') - Date.now(); if (isNaN(ms) || ms <= 0) return tx('connect.expired'); return tx('connect.requestExpires', { time: expiryClock(ms) }); };
function showConnect() {
  track('connect');
  const st = Q.get('cstep') || 'start';
  S.connect = { step: st, busy: false, msg: '', error: '', otpExpiresAt: st === 'otp' ? new Date(Date.now() + 590e3).toISOString() : null, left: null };
  connectRender();
}
function connectRender() {
  const C = S.connect || (S.connect = { step: 'start', busy: false, msg: '', error: '' });
  $('#nav').style.display = 'none'; closeSheet(); if (tg && tg.BackButton) tg.BackButton.hide();
  clearInterval(startConnectTimer.h);
  const idx = C.step === 'otp' ? 1 : C.step === 'loading' || C.step === 'done' ? 2 : 0;
  const dots = `<div class="cx-dots">${[tx('connect.stepConnect'), tx('connect.stepAuth'), tx('connect.stepCode')].map((l, i) => `<div class="cxd ${i === idx ? 'on' : ''} ${i < idx ? 'done' : ''}"><i>${i < idx ? '✓' : i + 1}</i><span>${esc(l)}</span></div>`).join('')}</div>`;
  let body = '';
  if (C.step === 'start') body = `<div class="cx-top"><div class="lg-mark"><span>🔗</span></div><h1>${esc(tx('connect.title'))}</h1><p>${esc(tx('connect.lead'))}</p></div>
    ${dots}
    <div class="glass cx-tip in"><b>${esc(tx('connect.whatHappens'))}</b><p>${esc(tx('connect.steps')).replace(/\n/g, '<br>')}</p></div>
    <button class="btn full" data-act="connectstart" ${C.busy ? 'disabled' : ''}>${C.busy ? '<span class="spin2"></span>' + esc(tx('connect.connecting')) : esc(tx('home.connectEclass'))}</button>
    <button class="btn ghost full" style="margin-top:10px" data-act="connectskip">${esc(tx('connect.skip'))}</button>
    <p class="note" style="text-align:center;margin-top:12px">${esc(tx('connect.skipLater'))}</p>`;
  else if (C.step === 'otp') body = `<div class="cx-top"><div class="lg-mark"><span>🔐</span></div><h1>${esc(tx('connect.enterCode'))}</h1><p>${esc(tx('connect.otpHint'))}</p></div>
    ${dots}
    <div class="cx-otp"><div class="cx-expire"><div class="cring" aria-hidden="true"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="26"/><circle class="pr" data-cring cx="32" cy="32" r="26" pathLength="100"/></svg></div><div class="cx-expire-tx"><b data-cexp="${esc(C.otpExpiresAt || '')}" data-ctext>${esc(expiryLabel(C.otpExpiresAt))}</b><span>${esc(tx('connect.afterExpiry'))}</span></div></div>
      <div class="otpwrap">${[0, 1, 2, 3, 4, 5].map(i => `<input class="otpbox" data-otpi="${i}" inputmode="numeric" autocomplete="${i === 0 ? 'one-time-code' : 'off'}" maxlength="1" aria-label="${esc(tx('connect.digit', { n: i + 1 }))}">`).join('')}</div></div>
    ${C.msg ? `<div class="cx-msg ok">${esc(C.msg)}</div>` : ''}${C.error ? `<div class="cx-msg bad">${esc(C.error)}</div>` : ''}
    <button class="btn full" data-act="connectotp" ${C.busy ? 'disabled' : ''}>${C.busy ? '<span class="spin2"></span>' + esc(tx('connect.checking')) : esc(tx('connect.verify'))}</button>
    <button class="btn ghost full" style="margin-top:10px" data-act="connectstart" ${C.busy ? 'disabled' : ''}>${esc(tx('connect.requestNew'))}</button>
    <p class="note" style="text-align:center;margin-top:12px">${esc(tx('connect.otpNote'))}</p>`;
  else if (C.step === 'loading') body = `<div class="cx-top"><div class="lg-mark"><span>📚</span></div><h1>${esc(tx('connect.loadingTitle'))}</h1><p>${esc(C.msg || tx('connect.loadingCourses'))}</p></div><div class="cx-load"><span class="spin2 big"></span></div><p class="note" style="text-align:center">${esc(tx('connect.loadingHint'))}</p>`;
  else if (C.step === 'done') body = `<div class="cx-top" data-confetti="1"><div class="lg-mark ok"><span>✓</span></div><h1>${esc(tx('connect.connected'))}</h1><p>${esc(tx('connect.doneHint'))}</p></div>
    <button class="btn full" data-act="connectdone">${esc(tx('connect.openTimetable'))}</button><button class="btn ghost full" style="margin-top:10px" data-act="connectskip">${esc(tx('connect.backToApp'))}</button>`;
  else body = `<div class="cx-top"><div class="lg-mark bad"><span>!</span></div><h1>${esc(tx('connect.paused'))}</h1><p>${esc(C.error || tx('common.error'))}</p></div>
    <button class="btn full" data-act="connectstart" ${C.busy ? 'disabled' : ''}>${esc(tx('common.retry'))}</button><button class="btn ghost full" style="margin-top:10px" data-act="connectskip">${esc(tx('connect.skip'))}</button>`;
  view.innerHTML = `<div class="connect in"><div class="lg-orb a"></div><div class="lg-orb b"></div>${body}<p class="c-foot">${esc(unofficial())}</p></div>`;
  if (C.step === 'otp') { startConnectTimer(); requestAnimationFrame(() => { const f = document.querySelector('[data-otpi="0"]'); if (f && !Q.has('shot')) f.focus(); }); }
  if (C.step === 'done') setTimeout(confetti, 300);
  scrollTo({ top: 0 });
}
function startConnectTimer() {
  clearInterval(startConnectTimer.h);
  const tick = () => {
    const el = document.querySelector('[data-cexp]'); if (!el) return;
    const ms = Date.parse(el.dataset.cexp || '') - Date.now();
    paintRequestRing(document.querySelector('[data-cring]'), ms);
    const t = document.querySelector('[data-ctext]'); if (t) t.textContent = ms <= 0 ? tx('connect.expired') : tx('connect.requestExpires', { time: expiryClock(ms) });
    if (ms <= 0) clearInterval(startConnectTimer.h);
  };
  tick(); startConnectTimer.h = setInterval(tick, 1000);
}
async function connectStart(password) {
  const C = S.connect || (S.connect = { step: 'start' });
  C.busy = true; C.error = ''; C.msg = ''; if (C.step !== 'otp') C.step = 'start';
  connectRender();
  S.userSync = true; // an explicit connect keeps the full overlay
  try { const r = await api('/api/eclass/connect', password ? { password } : {}); applyConnect(r); }
  catch (e) {
    C.busy = false;
    if (e.body && e.body.rateLimited) { C.step = 'error'; C.error = e.body.message || tx('login.manySigningIn'); connectRender(); return; }
    if (e.status === 401) { showLogin(e.why || 'signed out'); return; }
    if (e.status === 403) { gate(e.why); return; }
    C.step = 'error'; C.error = e.message || tx('refresh.requestFailed'); connectRender();
  }
}
function applyConnect(r) {
  const C = S.connect || (S.connect = {}); C.busy = false;
  if (r.otpExpiresAt) C.otpExpiresAt = r.otpExpiresAt;
  if (r.status === 'needs_password' || r.error === 'needs_password') { C.step = 'start'; connectRender(); askPassword('connect'); return; }
  if (r.throttled) { C.step = 'error'; C.error = tx('connect.retryAtCode', { when: kclock(r.retryAt) || tx('refresh.laterTime') }); connectRender(); return; }
  if (r.error === 'locked' || r.error === 'wrong' || r.status === 'login_blocked') { showLogin('login_blocked', r.message || ''); return; }
  if (r.status === 'otp_needed' || r.again) { C.step = 'otp'; C.msg = r.again ? tx('connect.codeOneMore') : ''; C.error = ''; connectRender(); return; }
  if (r.continue || r.status === 'eclass_loading') { C.step = 'loading'; C.msg = tx('connect.loadingCourses'); connectRender(); runConnectContinue(); return; }
  if (r.ok) { C.step = 'done'; connectRender(); return; }
  C.step = 'error'; C.error = r.error || tx('connect.noAnswer'); connectRender();
}
let connectRun = false;
async function runConnectContinue() {
  if (connectRun) return; connectRun = true; const C = S.connect; C.busy = true;
  try {
    for (let i = 0; i < 15; i++) {
      const r = await api('/api/sync/continue', {});
      const ps = r.privateSync || (S.data && S.data.state.privateSync) || {};
      if (r.busy) { await new Promise(x => setTimeout(x, 2500)); continue; }
      if (r.again) { C.busy = false; C.step = 'otp'; C.msg = tx('connect.codeOneMore'); if (ps.otpExpiresAt) C.otpExpiresAt = ps.otpExpiresAt; connectRender(); return; }
      if (!r.continue) {
        C.busy = false;
        if (r.ok === false) { C.step = 'error'; C.error = ps.message || r.error || tx('connect.signInFail'); } else { C.step = 'done'; }
        connectRender(); break;
      }
      C.msg = ps.message || tx('sync.loadingEclass'); connectRender();
    }
  } catch (e) { C.busy = false; C.step = 'error'; C.error = e.message || tx('connect.stillLoading'); connectRender(); }
  finally { connectRun = false; api('/api/feed').then(d => { d._v = Date.now(); S.data = d; }).catch(() => { }); }
}
async function submitConnectOtp() {
  const C = S.connect || (S.connect = {}); const code = [...document.querySelectorAll('[data-otpi]')].map(i => i.value).join('');
  if (!/^\d{6}$/.test(code)) { toast(tx('toast.enterOtp')); hap('error'); return; }
  C.busy = true; C.error = ''; C.msg = ''; connectRender();
  try {
    const r = await api('/api/otp', { code });
    C.busy = false;
    if (r.continue) { C.step = 'loading'; C.msg = tx('connect.codeConnecting'); connectRender(); runConnectContinue(); return; }
    if (r.again) { C.step = 'otp'; C.msg = tx('connect.codeOneMore'); C.error = ''; connectRender(); return; }
    if (r.stopped) { C.step = 'error'; C.error = r.error; connectRender(); return; }
    C.step = 'otp'; C.error = r.left != null ? tx('connect.codeRejectedLeft', { error: r.error || tx('connect.codeNotAccepted'), n: r.left }) : (r.error || tx('connect.codeNotAccepted')); connectRender();
  } catch (e) { C.busy = false; C.step = 'otp'; C.error = e.message || tx('connect.codeNotAccepted'); connectRender(); }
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
  const title = R.busy ? tx('refresh.running') : (R.error ? tx('refresh.errorTitle') : (R.result && R.result.throttled ? tx('refresh.pausedTitle') : tx('refresh.complete')));
  const steps = (R.steps || []).map((st, i) => `<div class="step"><span class="num ${st.st}">${st.st === 'ok' ? '✓' : st.st === 'busy' ? '…' : st.st === 'bad' ? '!' : (i + 1)}</span><div><div class="t">${esc(st.t)}</div>${st.d ? `<div class="s">${esc(st.d)}</div>` : ''}</div></div>`).join('');
  const res = R.result;
  let summary = '';
  if (res) {
    const last = res.lastSynced ? kday(res.lastSynced) + ' KST' : tx('sync.notYet');
    summary = `<div style="margin-top:12px">
      <div class="refresh-kv"><span>${esc(tx('sync.lastSynced'))}</span><b>${esc(last)}</b></div>
      <div class="refresh-kv"><span>${esc(tx('refresh.portalItems'))}</span><b>${res.portal == null ? '—' : res.portal}</b></div>
      <div class="refresh-kv"><span>${esc(tx('refresh.eclassItems'))}</span><b>${res.eclass == null ? '—' : res.eclass}</b></div>
      <div class="refresh-kv"><span>${esc(tx('sync.campusBoards'))}</span><b>${res.boards == null ? '—' : res.boards}</b></div></div>`
      + (res.throttled ? `<div class="banner warning" style="margin:12px 0 0"><div class="bt2"><b>${esc(tx('refresh.tooSoonTitle'))}</b><span>${esc(tx('refresh.tooSoonBody', { when: kclock(res.next) || tx('refresh.laterTime') }))}</span></div></div>` : '')
      + (res.errors && res.errors.length ? `<div class="banner danger" style="margin:12px 0 0"><div class="bt2"><b>${esc(tx('refresh.someFailed'))}</b><span>${esc(res.errors.join(' · '))}</span></div></div>` : '');
  }
  if (R.error) summary += `<div class="banner danger" style="margin:12px 0 0"><div class="bt2"><b>${esc(tx('refresh.couldntFinish'))}</b><span>${esc(R.error)}</span></div></div>`;
  return `<div class="sh-hero" style="--c:var(--color-brand-violet)"><div class="k" id="sheetTitle">${esc(tx('refresh.kicker'))}</div><h3>${esc(title)}</h3><p>${esc(tx('refresh.lead'))}</p></div>
    <div class="refresh-card" style="padding:8px 2px 0">${steps}${summary}
      ${R.busy ? '<div style="display:flex;justify-content:center;padding:16px"><span class="spin2"></span></div>' : `<button class="btn full" data-act="refreshdata" style="margin-top:16px">${esc(tx('refresh.again'))}</button><button class="btn ghost full" data-act="closesheet" style="margin-top:8px">${esc(tx('common.close'))}</button>`}
    </div>`;
}
function paintRefresh() { if (S.refresh) openSheet(refreshSheetHtml()); }
function showRefreshPreset(kind) {
  const now = new Date().toISOString();
  if (kind === 'busy') S.refresh = { busy: true, steps: [{ t: tx('refresh.stepRequest'), st: 'ok', d: tx('refresh.stepRequestOk') }, { t: tx('refresh.stepEclass'), st: 'busy', d: tx('refresh.stepEclassHint') }], result: null, error: null };
  else S.refresh = { busy: false, steps: [{ t: tx('refresh.stepPortalOk'), st: 'ok', d: tx('refresh.stepCompleted') }, { t: tx('refresh.stepBoards'), st: 'ok', d: tx('refresh.stepChecked') }], result: { lastSynced: now, portal: 24, eclass: 18, boards: 6, errors: [] }, error: null };
  paintRefresh();
}
async function refreshData() {
  if (S.refresh && S.refresh.busy) return;
  S.userSync = true; // explicit refresh keeps the full overlay
  S.refresh = { busy: true, steps: [{ t: tx('refresh.stepRequest'), st: 'busy', d: tx('refresh.stepRequestHint') }], result: null, error: null };
  paintRefresh(); render();
  const step = (t, st, d) => { const steps = S.refresh.steps.map(s => s.st === 'busy' && st !== 'busy' ? { ...s, st: 'ok' } : s); steps.push({ t, st, d }); S.refresh.steps = steps; paintRefresh(); };
  try {
    const r = await api('/api/sync', {});
    if (S.data && r.privateSync) S.data.state.privateSync = r.privateSync;
    if (r.status === 'needs_password' || r.error === 'needs_password') { S.refresh.busy = false; closeSheet(); askPassword('sync'); return; }
    if (r.error === 'locked' || r.error === 'wrong' || r.status === 'login_blocked') { S.refresh.busy = false; closeSheet(); showLogin('login_blocked', r.message || ''); return; }
    if (r.status === 'otp_needed' || r.again) { S.refresh.busy = false; closeSheet(); toast(tx('toast.enterAuth')); showConnect(); return; }
    if (r.throttled) {
      S.refresh.steps[0] = { t: tx('refresh.stepRateLimited'), st: 'warn', d: tx('refresh.stepRateLimitedHint') };
      S.refresh.result = { throttled: true, next: r.nextAllowedAt || (r.privateSync && r.privateSync.nextAllowedAt) };
    } else if (r.skipped) {
      S.refresh.steps[0] = { t: tx('refresh.stepAlready'), st: 'warn', d: tx('refresh.stepAlreadyHint') };
    } else if (r.ok === false) {
      S.refresh.steps[0] = { t: tx('refresh.stepPortalFail'), st: 'bad', d: (r.privateSync && r.privateSync.message) || r.error || tx('sync.failed') };
      S.refresh.result = { errors: [(r.privateSync && r.privateSync.message) || r.error || tx('sync.failed')] };
    } else {
      S.refresh.steps[0] = { t: tx('refresh.stepPortalReq'), st: 'ok', d: r.status === 'ok' ? tx('refresh.stepPortalAnswered') : (r.status || tx('refresh.stepRequested')) };
      if (r.continue || r.status === 'eclass_loading') {
        step(tx('refresh.stepEclass'), 'busy', tx('refresh.stepEclassSmall'));
        for (let i = 0; i < 15; i++) {
          const c = await api('/api/sync/continue', {});
          if (c.privateSync && S.data) S.data.state.privateSync = c.privateSync;
          if (c.again || (c.privateSync && c.privateSync.status === 'otp_needed')) { S.refresh.busy = false; closeSheet(); toast(tx('toast.eclassAsksCode')); showConnect(); return; }
          if (!c.continue) {
            const msg = (c.privateSync && c.privateSync.message) || '';
            step(c.ok === false ? tx('refresh.stepEclassStop') : tx('refresh.stepEclassLoaded'), c.ok === false ? 'bad' : 'ok', msg);
            if (c.ok === false) S.refresh.result = { ...(S.refresh.result || {}), errors: [msg || c.error || tx('refresh.stepEclassStop')] };
            break;
          }
          if (c.busy) await new Promise(x => setTimeout(x, 2500));
          else { const last = S.refresh.steps[S.refresh.steps.length - 1]; last.d = (c.privateSync && c.privateSync.message) || last.d; paintRefresh(); }
        }
      }
    }
    step(tx('refresh.stepFeed'), 'busy');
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
    step(tx('refresh.stepDone'), 'ok', res.throttled ? tx('refresh.stepDoneSaved') : tx('refresh.stepDoneOk'));
  } catch (e) {
    if (e.status === 401) { S.refresh.busy = false; closeSheet(); return; }
    if (e.status === 403) { S.refresh.busy = false; closeSheet(); gate(e.why); return; }
    S.refresh.error = e.message || tx('refresh.requestFailed');
    const last = S.refresh.steps[S.refresh.steps.length - 1]; if (last && last.st === 'busy') last.st = 'bad';
  } finally {
    if (S.refresh) S.refresh.busy = false;
    paintRefresh();
    if ($('#nav').style.display !== 'none') render();
  }
}


// ---- password prompt ----
function askPassword(kind) {
  S.ppw = { kind, keep: false };
  openSheet(`<div class="sh-hero" style="--c:#7B3FE4"><div class="k">${esc(tx('account.passwordNeeded'))}</div><h3>${esc(kind === 'connect' ? tx('home.connectEclass') : tx('account.syncYourPortal'))}</h3><p>${esc(tx('account.passwordOnceHint'))}</p></div>
    <label class="fld" style="margin-top:16px"><span>${esc(tx('login.password'))}</span><div class="lg-in"><input id="ppw" type="password" autocomplete="current-password" placeholder="${esc(tx('login.placeholderPw'))}"><button type="button" class="lg-eye" data-act="ppweye" aria-label="${esc(tx('login.showPw'))}">${EYE}</button></div></label>
    <button class="act" data-act="ppwtoggle" style="margin-top:14px;height:auto;padding:8px 12px;color:var(--tx)"><span class="sw ${S.ppw.keep ? 'on' : ''}" id="ppwSw"></span> ${esc(tx('account.staySignedIn'))}</button>
    <div class="lg-err" id="ppwErr" role="alert"></div>
    <button class="btn full" style="margin-top:14px" data-act="ppwgo">${esc(tx('common.continue'))}</button>`);
}
async function submitPassword() {
  const pw = ($('#ppw') || {}).value || ''; const err = $('#ppwErr');
  if (!pw) { if (err) err.textContent = tx('login.enterPw'); return; }
  const { kind, keep } = S.ppw || {};
  const b = document.querySelector('[data-act="ppwgo"]'); if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>' + esc(tx('common.working')); }
  if (kind === 'connect') { closeSheet(); S.connect = S.connect || { step: 'start' }; connectStart(pw); return; }
  try {
    const r = await api('/api/sync', { password: pw, keep: keep === true });
    if (S.data) S.data.state.privateSync = r.privateSync || S.data.state.privateSync;
    closeSheet(); hap('ok');
    if (r.status === 'needs_password') { askPassword('sync'); return; }
    if (r.error === 'locked' || r.error === 'wrong') { toast(r.message || tx('toast.signInPaused')); }
    else if (r.ok === false) toast(r.privateSync && r.privateSync.message || tx('sync.failed'));
    else toast(r.throttled ? tx('toast.nextSyncLater') : tx('sync.syncing'));
    if (r.continue) runContinue();
    render();
  } catch (e) {
    if (b) { b.disabled = false; b.textContent = tx('common.continue'); }
    if (err) err.textContent = e.status === 429 ? tx('account.pausedLater') : (e.body && e.body.message) || e.message || tx('refresh.requestFailed');
  }
}

// ---- account & privacy ----
async function loadAccount() { try { S.acct = await api('/api/account'); S.acctErr = null; } catch (e) { S.acct = S.acct || {}; S.acctErr = e.message || tx('common.error'); } }
async function forgetPassword() {
  hap('medium');
  try { await api('/api/account/forget-password', {}); if (S.acct) S.acct.savedPassword = false; toast(tx('toast.pwRemoved')); render(); }
  catch { toast(tx('toast.pwRemoveFailed')); }
}
async function disconnectEclass() {
  hap('medium');
  try { await api('/api/eclass/disconnect', {}); if (S.acct) S.acct.eclass = { connected: false }; toast(tx('toast.eclassDisconnected')); render(); }
  catch { toast(tx('toast.eclassDisconnectFailed')); }
}
function deleteSheet() {
  openSheet(`<div class="sh-hero danger"><div class="k">${esc(tx('delete.undone'))}</div><h3>${esc(tx('delete.title'))}</h3><p>${esc(tx('delete.body'))}</p></div>
    <label class="fld" style="margin-top:16px"><span>${esc(tx('delete.typeDelete'))}</span><input id="delWord" autocomplete="off" autocapitalize="characters" placeholder="DELETE"></label>
    <button class="btn danger full" data-act="delaccount" id="delGo" style="margin-top:14px" disabled>${esc(tx('delete.confirm'))}</button>
    <p class="note" style="margin-top:10px">${esc(tx('delete.hashNote'))}</p>`);
}
async function deleteAccount() {
  const w = ($('#delWord') || {}).value || ''; const b = $('#delGo');
  if (w !== 'DELETE') { toast(tx('delete.typeHint')); return; }
  if (b) { b.disabled = true; b.innerHTML = '<span class="spin2"></span>' + esc(tx('delete.deleting')); }
  try {
    await api('/api/account/delete', { confirm: 'DELETE' });
    Sess.clear(); closeSheet(); S.data = null; S.acct = null; S.celebrated = false; hap('ok');
    showConsent(tx('delete.doneNote'));
  } catch (e) { hap('error'); const j = e.body || {}; toast(j.error === 'stale' ? tx('delete.stale') : tx('delete.failed')); if (b) { b.disabled = false; b.textContent = tx('delete.confirm'); } }
}

// ---- gate ----
function gate(why) {
  $('#nav').style.display = 'none'; S.loading = false;
  view.innerHTML = `<div class="gate in">${brandMark()}${illo('waving_hand', 96)}<h2>${esc(tx('gate.openFrom'))}<br>${botHandle()}</h2><p>${esc(why === 'forbidden' ? tx('gate.needSession') : tx('gate.launchHint'))}</p><span class="badge-un">${esc(tx('gate.unofficialBadge'))}</span></div>`;
}

// ---- boot ----
function bootError() {
  $('#nav').style.display = 'none'; S.loading = false;
  view.innerHTML = `<div class="gate in">${brandMark()}${illo('waving_hand', 96)}<h2>${esc(tx('gate.serverDown'))}</h2><p>${esc(tx('gate.serverDownHint'))}</p><button class="btn btn-primary" data-act="bootretry">${esc(tx('common.retry'))}</button></div>`;
}
async function boot() {
  if (!initData && !DEMO) return gate();
  // Load the stored token BEFORE /api/me. A cache-busting reload used to call /api/me with an empty
  // x-session, get signedIn:false, then clear a still-valid Stay-signed-in token.
  if (!DEMO) { await Sess.load(); }
  // Start the feed while /api/me is in flight; load() reuses it instead of asking for the same data twice.
  if (!DEMO && Sess.t) S.feedPre = api('/api/feed', undefined, { quiet401: true }).catch(() => null);
  let me = null;
  try { me = await api('/api/me'); try { sessionStorage.setItem('ks_me', JSON.stringify(me)); } catch {} }
  catch (e) {
    if (e.status === 403) return gate(e.why);
    if (e.status === 401) { /* handled below as an empty profile, like before */ }
    else { // network / timeout / 5xx: never fall through to the university picker. Keep cached state, or ask to retry.
      let cached = null; try { cached = JSON.parse(sessionStorage.getItem('ks_me') || 'null'); } catch {}
      if (cached && (DEMO || Sess.t)) me = cached; else return bootError();
    }
  }
  S.me = me || {};
  applyLangFrom(S.me);
  claimStartRef();
  const forcePicker = Q.has('picker') || Q.get('tab') === 'picker';
  const uniReady = !!(S.me.university && S.me.university.ready);
  if (forcePicker || (!uniReady && Q.get('tab') !== 'consent' && !Q.has('consent') && Q.get('tab') !== 'login')) return showPicker();
  if (S.me.consent === false || Q.get('tab') === 'consent' || Q.has('consent')) return showConsent();
  if (Q.get('tab') === 'login') return showLogin(Q.get('why') || '');
  if (!DEMO && !Sess.t) return showLogin('');
  if (!DEMO && S.me.signedIn === false) { Sess.clear(); return showLogin('session expired'); }
  AppLock.load();
  if (S.me.applock && S.me.applock.enabled && !AppLock.unlocked) return showAppLock();
  if (Q.get('tab') === 'connect') { await load(true); return showConnect(); }
  await load(true);
  if (Q.get('connect') === 'eclass') showConnect();
  loadFacultyIdle(); // after the first screen is painted
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const gradTrack = e.target.closest('[data-gradtrack]');
  if (gradTrack) {
    e.preventDefault();
    const uni = uniId();
    const rules = L.graduationRules ? L.graduationRules(uni) : { tracks: [] };
    const track = (rules.tracks || []).find(x => x.id === gradTrack.dataset.gradtrack);
    const cur = $('#gradRequired') ? currentGradState() : loadGradPrefs(uni, rules, 15);
    cur.track = track ? track.id : '';
    if (track) cur.required = track.total;
    saveGradPrefs(cur);
    hap('sel');
    render();
    return;
  }
  const langBtn = e.target.closest('[data-langapp]'); if (langBtn) { e.preventDefault(); chooseLang(langBtn.dataset.langapp); return; }
  const themePrefBtn = e.target.closest('[data-themepref]'); if (themePrefBtn) { e.preventDefault(); setThemePref(themePrefBtn.dataset.themepref); hap('sel'); render(); return; }
  const pick = e.target.closest('[data-pickuni]'); if (pick) { e.preventDefault(); if (pick.dataset.primary) pickPrimary(pick); else chooseUniversity(pick.dataset.pickuni); return; }
  const ntf = e.target.closest('[data-notifyuni]'); if (ntf) { e.preventDefault(); notifyUniversity(ntf.dataset.notifyuni); return; }
  const t = e.target.closest('[data-asg],[data-asgc],[data-back],[data-sfdel],[data-mail],[data-cct],[data-tpl],[data-lang],[data-mailact],[data-cdel],[data-cedit],[data-v],[data-go],[data-act],[data-alert],[data-id],[data-open],[data-cls],[data-course],[data-sub],[data-day],[data-cal],[data-calm],[data-sort],[data-matcourse],[data-matcourse2],[data-matopen],[data-matsend]'); if (!t) return;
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
  if (t.dataset.act === 'otp') { const c = (($('#otp') || {}).value || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) { toast(tx('toast.enterOtp')); hap('error'); return; } t.disabled = true; t.textContent = tx('common.checking');
    try { const r = await api('/api/otp', { code: c }); if (r.continue) { toast(tx('toast.codeConnecting')); hap('ok'); await load(); runContinue(); return; } else if (r.again) { toast(tx('toast.codeNext')); hap('ok'); } else if (r.ok === false) { toast(r.wrong ? tx('toast.wrongCodeNext') : (r.error || tx('toast.codeRejected'))); hap('error'); } else { toast(tx('toast.eclassConnected')); hap('ok'); } } catch (er) { toast(er.message); hap('error'); }
    await load(); return; }
  if (t.dataset.act === 'aisend') { aiSend(); return; }
  if (t.dataset.act === 'airetry') { aiSend(S.aiLastQ); return; }
  if (t.dataset.act === 'pweye') { const i = $('#lgPw'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.innerHTML = show ? EYE_OFF : EYE; t.setAttribute('aria-pressed', show); t.setAttribute('aria-label', show ? tx('login.hidePw') : tx('login.showPw')); hap('sel'); return; }
  if (t.dataset.act === 'themetoggle') { toggleTheme(); return; }
  if (t.dataset.act === 'signout') { signOut(); return; }
  if (t.dataset.act === 'applock') { hap('sel'); openApplockSettings(); return; }
  if (t.dataset.act === 'applockdig' && t.dataset.d) { applockDig(t.dataset.d); return; }
  if (t.dataset.act === 'applockdel') { applockDel(); return; }
  if (t.dataset.act === 'applockbio') { applockBio(); return; }
  if (t.dataset.act === 'applockchangepin') { S.pinUi = { mode: 'current', pin: '', pending: '', err: '', inSheet: true }; showApplockSheet(); return; }
  if (t.dataset.act === 'applockdisable') { S.pinUi = { mode: 'disable', pin: '', err: '', inSheet: true }; showApplockSheet(); return; }
  if (t.dataset.act === 'applocktogglebio') { applockEnableBio(!((S.me && S.me.applock && S.me.applock.bio))); return; }
  if (t.dataset.act === 'applockenablebio') { applockEnableBio(true); return; }
  if (t.dataset.act === 'applockskipbio') { closeSheet(); hap('ok'); render(); return; }
  if (t.dataset.act === 'asgorig') { hap('sel'); S.asgOrig = !S.asgOrig; render(); return; }
  if (t.dataset.act === 'asgsort') { hap('sel'); S.asgDesc = !S.asgDesc; render(); return; }
  if (t.dataset.act === 'subreview') { hap('medium'); S.sm.step = 'confirm'; render(); scrollTo({ top: 0 }); return; }
  if (t.dataset.act === 'subedit' || t.dataset.act === 'subretry') { hap('sel'); S.sm.step = 'form'; render(); return; }
  if (t.dataset.act === 'subgo') { hap('heavy'); subGo(); return; }
  if (t.dataset.act === 'copysubtext') { try { await navigator.clipboard.writeText(S.sm.text); toast(tx('subm.textCopied')); hap('ok'); } catch { toast(tx('subm.copyFailed')); } return; }
  if (t.dataset.act === 'addcontact') { addContactSheet(); return; }
  if (t.dataset.cedit) { const c = contacts().find(x => x.id === t.dataset.cedit); if (c) addContactSheet(c); return; }
  if (t.dataset.act === 'savecontact') {
    const f = n => ($('#c_' + n) || {}).value || ''; const F = facultyApi();
    const name = f('name').trim(); const email = f('email').trim();
    if (!name) { toast(tx('contacts.nameRequired')); hap('error'); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast(tx('contacts.checkEmail')); hap('error'); return; }
    const c = { id: f('id') || Math.random().toString(36).slice(2, 10), name, email, role: f('role').trim(), course: f('course').trim() };
    closeSheet();
    const list = (S.contacts || []).slice();
    const ix = list.findIndex(x => x.id === c.id || (F.sameProfessorName(x.name, c.name) && (!c.course || !x.course || x.course === c.course)));
    if (ix >= 0) list[ix] = { ...list[ix], ...c, id: list[ix].id };
    else list.push(c);
    saveContacts(list); return;
  }
  if (t.dataset.cls) { classSheet(t.dataset.cls); return; }
  if (t.dataset.course) { courseSheet(t.dataset.course); return; }
  if (t.dataset.matcourse) { hap('sel'); closeSheet(); matByName(t.dataset.matcourse); return; }
  if (t.dataset.matcourse2) { hap('sel'); matOpenCourse(t.dataset.matcourse2); return; }
  if (t.dataset.matopen) { const [mc, mid] = t.dataset.matopen.split('::'); matOpenFile(mc, mid); return; }
  if (t.dataset.matsend) { const [sc, sid] = t.dataset.matsend.split('::'); matSend(sc, sid, t); return; }
  if (t.dataset.id) { const it = findItem(t.dataset.id); if (it) itemSheet(it); return; }
  if (t.dataset.open) { hap('medium'); tg && tg.openLink ? tg.openLink(t.dataset.open) : open(t.dataset.open, '_blank', 'noopener'); return; }
  if (t.dataset.alert) { const k = t.dataset.alert; const v = !(S.data.state.alerts[k] !== false); S.data.state.alerts[k] = v; render(); hap('light'); try { S.data.state = (await api('/api/state', { alerts: { [k]: v } })).state; } catch { toast(tx('contacts.saveFailed')); S.data.state.alerts[k] = !v; render(); } return; }
  const a = t.dataset.act;
  if (a === 'changeuni') { S.picker = null; showPicker(); return; }
  if (a === 'pickother') { pickerOther(true); return; }
  if (a === 'pickback') { pickerOther(false); return; }
  if (a === 'consentagree') { acceptConsent(); return; }
  if (a === 'consentnotice') { openSheet(privacyHtml()); return; }
  if (a === 'passwordhow') { openSheet(`<div class="sh-hero" style="--c:#7B3FE4"><div class="k">${esc(tx('login.unofficialBadge'))}</div><h3>${esc(tx('password.title'))}</h3><p>${esc(tx('password.sub'))}</p></div>${passwordFactsHtml()}`); return; }
  if (a === 'privacyopen') { openSheet(privacyHtml()); return; }
  if (a === 'keeptoggle') { S.login.keep = !S.login.keep; t.setAttribute('aria-checked', S.login.keep); const sw = t.querySelector('.sw'); if (sw) sw.classList.toggle('on', S.login.keep); const sm = t.querySelector('.lks small'); if (sm) sm.textContent = S.login.keep ? tx('login.stayOn') : tx('login.stayOff'); hap('sel'); return; }
  if (a === 'inviteshare') { shareInvite(); return; }
  if (a === 'invitecopy') { copyInvite(false); return; }
  if (a === 'invitecopytext') { copyInvite(true); return; }
  if (a === 'inviteqr') { qrSheet(); return; }
  if (a === 'eclassconnect') { closeSheet(); showConnect(); return; }
  if (a === 'connectstart') { connectStart(); return; }
  if (a === 'connectotp') { submitConnectOtp(); return; }
  if (a === 'connectskip') { connectSkip(); return; }
  if (a === 'connectdone') { connectDone(); return; }
  if (a === 'matretry') { S.mat = S.mat || {}; S.mat.courses = null; loadMatCourses(true); return; }
  if (a === 'matretryone') { loadMatCourse(S.mat && S.mat.sel, false); return; }
  if (a === 'matrefresh') { hap('medium'); loadMatCourse(S.mat && S.mat.sel, true); return; }
  if (a === 'matlist') { hap('sel'); if (S.mat) { S.mat.sel = null; S.mat.data = null; } render(); return; }
  if (a === 'retrycontacts') { if (S.cLoading) return; S.cLoading = 1; loadContacts().then(() => { S.cLoading = 0; render(); }); return; }
  if (a === 'retryaccount') { if (S.aLoading) return; S.aLoading = 1; loadAccount().then(() => { S.aLoading = 0; render(); }); return; }
  if (a === 'retryinvite') { S.inviteErr = null; loadInvite(true).then(() => { if (S.sub === 'invite') render(); }); return; }
  if (a === 'ppweye') { const i = $('#ppw'); if (!i) return; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; t.innerHTML = show ? EYE_OFF : EYE; t.setAttribute('aria-label', show ? tx('login.hidePw') : tx('login.showPw')); return; }
  if (a === 'ppwtoggle') { S.ppw.keep = !S.ppw.keep; const sw = $('#ppwSw'); if (sw) sw.classList.toggle('on', S.ppw.keep); hap('sel'); return; }
  if (a === 'ppwgo') { submitPassword(); return; }
  if (a === 'forgetpw') { forgetPassword(); return; }
  if (a === 'eclassreconnect') { showConnect(); return; }
  if (a === 'eclassdisconnect') { disconnectEclass(); return; }
  if (a === 'deleteaccount') { deleteSheet(); return; }
  if (a === 'delaccount') { deleteAccount(); return; }
  if (a === 'unofficial') { openSheet(`<div class="sh-hero"><div class="k">${esc(tx('about.sheetTitle'))}</div><div style="display:flex;gap:10px;align-items:center;margin:8px 0">${brandMark()}${illo('graduation_cap', 64)}</div><h3>${esc(tx('about.sheetHead'))}</h3><p>${esc(unofficial())}</p></div><div class="pn" style="padding:8px 2px"><p>${esc(tx('about.sheetBody'))}</p></div>`); return; }
  if (a === 'refresh') { hap('medium'); load('force'); }
  if (a === 'bootretry') { boot(); return; }
  if (a === 'refreshdata') { hap('medium'); closeSheet(); refreshData(); return; }
  if (a === 'closesheet') { closeSheet(); return; }
  if (a === 'navback') { if (S.sub === 'compose') go('more', 'contacts'); else if (S.sub === 'submit') go('more', 'assignment'); else if (S.sub === 'assignment') go('more', 'assignments'); else if (S.sub === 'assignments' && S.asgFrom === 'home') go('home'); else if (S.sub) go('more'); else go('home'); return; }
  if (a === 'syncsheet') syncSheet();
  if (a === 'pause') { const v = !S.data.state.paused; S.data.state.paused = v; render(); hap('medium'); try { S.data.state = (await api('/api/state', { paused: v })).state; toast(v ? tx('toast.alertsPaused') : tx('toast.alertsOn')); } catch { toast(tx('contacts.saveFailed')); } render(); }
  if (a === 'sync') { hap('medium'); S.syncStart = null; S.syncPct = 0; S.userSync = true;
    // e-class is mid-flow (stuck): resume the continue loop instead of /api/sync, which is throttled or skipped here
    if (S.data && S.data.state.privateSync && S.data.state.privateSync.status === 'eclass_loading') { contRun = false; const rc = await runContinue(); if (!rc || !rc.noFlow) { closeSheet(); render(); return; } }
    try { const r = await api('/api/sync', {}); if (r.status === 'needs_password') { closeSheet(); askPassword('sync'); return; } S.data.state.privateSync = r.privateSync; const hm = t => t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) : ''; if (r.throttled) { hap('warning'); toast(tx('toast.tooSoonSync', { when: hm(r.nextAllowedAt || r.privateSync.nextAllowedAt) }) + (r.eclassConnected === false ? tx('toast.tooSoonConnect') : '')); } else if (r.skipped) { toast(tx('toast.syncRunning')); } else if (r.ok === false) { hap('error'); toast(r.privateSync.message || tx('sync.failed')); } else { hap('ok'); toast(r.status === 'otp_needed' ? tx('toast.enterAuth') : r.continue ? tx('toast.portalThenEclass') : tx('toast.syncComplete')); if (r.continue) runContinue(); } } catch { hap('error'); toast(tx('toast.syncRequestFailed')); } closeSheet(); render(); }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button') { e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => { if (e.target.id === 'ckAgree' || e.target.id === 'ckAge') { if (S.consent) S.consent[e.target.id === 'ckAgree' ? 'agree' : 'age'] = e.target.checked; updateConsentBtn(); return; } if (e.target.id === 'sfile') { const fs = [...e.target.files]; const bad = fs.filter(f => !DOCS.test(f.name) && !/^image\//.test(f.type)); const big = fs.filter(f => f.size > MAXF); S.sm.files = S.sm.files.concat(fs.filter(f => !bad.includes(f))).slice(0, 10); if (bad.length) toast(tx('subm.fileTypeBad', { n: bad.length })); else if (big.length) toast(tx('subm.fileTooBig')); hap(bad.length || big.length ? 'warning' : 'light'); render(); return; } if (e.target.id === 'sortSel') { hap('sel'); S.sort = e.target.value; render(); } });
document.addEventListener('toggle', e => { if (e.target && e.target.id === 'gradPlan') S.gradPlanOpen = !!e.target.open; }, true);
document.addEventListener('input', e => { const oi = e.target.dataset && e.target.dataset.otpi;
  if (oi != null) { const v = (e.target.value || '').replace(/\D/g, '').slice(-1); e.target.value = v; if (v && +oi < 5) { const n = document.querySelector(`[data-otpi="${+oi + 1}"]`); if (n) n.focus(); } return; }
  if (e.target.id === 'delWord') { const b = $('#delGo'); if (b) b.disabled = e.target.value !== 'DELETE'; return; }
  const sm = e.target.dataset && e.target.dataset.sm; if (sm) { S.sm[sm] = e.target.value; const b = document.querySelector('[data-act=subreview]'); if (b) b.disabled = !(S.sm.files.length || S.sm.text.trim()); return; } const m = e.target.dataset && e.target.dataset.mf; if (m) { S.mail[m] = e.target.value; return; } if (e.target.dataset && e.target.dataset.grad) { paintGradLive(); return; } if (e.target.id === 'q') { S.q = e.target.value; clearTimeout(S.qt); S.qt = setTimeout(render, 140); } });
$('#sheetBg').onclick = closeSheet;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').classList.contains('open')) { e.preventDefault(); closeSheet(); } });
addEventListener('resize', moveNavPill);
(() => { let y0 = null, d = 0; const p = $('#ptr');
  const yTop = () => { const el = pageScroller(); return el ? el.scrollTop : scrollY; };
  addEventListener('touchstart', e => { y0 = yTop() <= 0 && !$('#sheet').classList.contains('open') ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 == null) return; d = Math.max(0, Math.min(90, e.touches[0].clientY - y0)); p.style.height = d * .7 + 'px'; }, { passive: true });
  addEventListener('touchend', () => { if (y0 != null && d > 70) { hap('medium'); load('force'); } p.style.height = 0; y0 = null; d = 0; });
})();
// swipe-down to close sheet
(() => { let y0 = null; const sh = $('#sheet'); sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true }); sh.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 80) closeSheet(); y0 = null; }, { passive: true }); })();

// ---------- boot ----------
function themePref() {
  const q = Q.get('theme');
  if (q === 'light' || q === 'dark' || q === 'auto') return q;
  try { const s = localStorage.getItem('ks_theme'); if (s === 'light' || s === 'dark' || s === 'auto') return s; } catch {}
  return 'auto';
}
function resolvedTheme(pref) {
  const p = pref || themePref();
  if (p === 'light' || p === 'dark') return p;
  const tgScheme = tg && (tg.colorScheme === 'light' || tg.colorScheme === 'dark') ? tg.colorScheme : '';
  if (tgScheme) return tgScheme;
  try { return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch { return 'dark'; }
}
function applyTheme() {
  const pref = themePref();
  const th = resolvedTheme(pref);
  document.documentElement.dataset.theme = th;
  document.documentElement.dataset.themePref = pref;
  try {
    const c = th === 'light' ? '#F3F1FF' : '#0B0820';
    tg.setHeaderColor(c); tg.setBackgroundColor(c); tg.setBottomBarColor && tg.setBottomBarColor(c);
  } catch {}
  return th;
}
function setThemePref(pref) {
  const p = (pref === 'light' || pref === 'dark') ? pref : 'auto';
  if (!Q.has('shot')) { try { localStorage.setItem('ks_theme', p); } catch {} }
  applyTheme();
}
function toggleTheme() {
  const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
  setThemePref(next);
  hap('sel');
  render();
}
applyTheme();
if (Q.has('shot')) document.documentElement.classList.add('shot');
if (Q.get('safe')) document.documentElement.style.setProperty('--tg-safe-top', (+Q.get('safe') || 0) + 'px');
if (Q.get('asg')) { S.asgFrom = 'more'; }
if (tg) { tg.ready(); tg.expand(); try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch {} tg.onEvent && tg.onEvent('themeChanged', () => { if (themePref() === 'auto') { applyTheme(); render(); } });
  const safe = () => { try {
    const inset = (a, b) => ((a && a) || 0) + ((b && b) || 0);
    const st = inset(tg.safeAreaInset && tg.safeAreaInset.top, tg.contentSafeAreaInset && tg.contentSafeAreaInset.top);
    const sb = inset(tg.safeAreaInset && tg.safeAreaInset.bottom, tg.contentSafeAreaInset && tg.contentSafeAreaInset.bottom);
    document.documentElement.style.setProperty('--tg-safe-top', st + 'px');
    document.documentElement.style.setProperty('--tg-safe-bottom', sb + 'px');
  } catch {} };
  safe(); tg.onEvent && ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged'].forEach(ev => tg.onEvent(ev, safe));
  tg.BackButton && tg.BackButton.onClick(() => { if ($('#sheet').classList.contains('open')) closeSheet(); else if (S.sub === 'compose') go('more', 'contacts'); else if (S.sub === 'submit') go('more', 'assignment'); else if (S.sub === 'assignment') go('more', 'assignments'); else if (S.sub === 'assignments' && S.asgFrom === 'home') go('home'); else if (S.sub) go('more'); else go('home'); }); }
setInterval(() => {
  if ($('#sheet').classList.contains('open') || !S.data || document.hidden) return;
  // Never re-render over a field the student is typing in (compose, submit, search, grad inputs).
  const ae = document.activeElement;
  if (ae && ae.closest && ae.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (S.sub === 'compose' || S.sub === 'submit') return;
  render();
}, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && Date.now() - S.data._v > 5 * 6e4) load(true); });
window.__ks = { S, render, D };
boot();
})();
