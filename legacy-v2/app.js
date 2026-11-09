(() => {
'use strict';
const tg = window.Telegram && Telegram.WebApp;
const initData = tg ? tg.initData : '';
const DEMO = new URLSearchParams(location.search).has('demo');
const $ = s => document.querySelector(s);
const view = $('#view');
const ICON = { news: 'icon_news_256.svg', scholar: 'icon_scholarships_256.svg', jobs: 'icon_jobs_256.svg', eclass: 'icon_eclass_256.svg', portal: 'icon_portal_256.svg', settings: 'icon_settings_256.svg' };
const LABEL = { news: 'News', scholar: 'Scholarships', jobs: 'Jobs', eclass: 'E-class', portal: 'Portal' };
const S = { data: null, view: new URLSearchParams(location.search).get('tab') || 'home', seg: {}, q: '', loading: true };
if (S.view === 'scholar' || S.view === 'jobs') { S.seg.news = S.view; S.view = 'news'; }

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hap = (k = 'light') => { try { k === 'ok' || k === 'error' || k === 'warning' ? tg.HapticFeedback.notificationOccurred(k === 'ok' ? 'success' : k) : k === 'sel' ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.impactOccurred(k); } catch {} };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); };
const parseDate = s => { if (!s) return null; let x = String(s).trim().replace(/\./g, '-').replace(/-\s*$/, '').replace(' ', 'T'); if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(x)) x += 'T23:59'; if (!/[zZ]|[+-]\d\d:?\d\d$/.test(x)) x += '+09:00'; const d = new Date(x); return isNaN(d) ? null : d; };
const ago = iso => { if (!iso) return 'never'; const d = typeof iso === 'number' ? new Date(iso) : (parseDate(iso) || new Date(iso)); if (isNaN(d)) return String(iso); const m = Math.round((Date.now() - d) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; return Math.round(h / 24) + ' d ago'; };
function left(due) { const d = parseDate(due); if (!d) return null; const ms = d - Date.now(); const abs = Math.abs(ms); const days = Math.floor(abs / 864e5), hrs = Math.floor(abs % 864e5 / 36e5), mins = Math.floor(abs % 36e5 / 6e4); return { ms, days, hrs, mins, txt: ms < 0 ? 'overdue' : days ? `${days}d ${hrs}h left` : hrs ? `${hrs}h ${mins}m left` : `${mins}m left`, cls: ms < 0 ? 'bad' : ms < 864e5 ? 'bad' : ms < 3 * 864e5 ? 'warn' : '' }; }
const todayName = () => new Date().toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Seoul' }).toLowerCase();
const KDAY = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금', sat: '토', sun: '일' };
const isToday = it => { const d = String(it.day || '').toLowerCase(); const t = todayName(); return d.startsWith(t) || d.includes(KDAY[t]); };

async function api(path, body) {
  if (DEMO) return demoApi(path, body);
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'x-init-data': initData, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.why = j.why; e.status = r.status; throw e; }
  return j;
}

// ---------- rendering ----------
const all = () => S.data ? S.data.items : { news: [], scholar: [], jobs: [], eclass: [], portal: [] };
const match = it => !S.q || (it.title + ' ' + (it.course || '') + ' ' + (it.label || '')).toLowerCase().includes(S.q.toLowerCase());
function card(it, i = 0) {
  const l = it.type === 'assignment' && it.due ? left(it.due) : null;
  const right = it.type === 'grade' && it.score ? `<div class="grade">${esc(it.score)}</div>` : it.type === 'attendance' && it.status ? `<span class="pill ${/결석|absent/i.test(it.status) ? 'bad' : /지각|late/i.test(it.status) ? 'warn' : ''}">${esc(it.status)}</span>` : '';
  return `<div class="card" style="animation-delay:${Math.min(i, 10) * 30}ms" data-id="${esc(it.tab)}::${esc(it.id)}">
    <div class="ic"><img src="/img/${ICON[it.tab]}" alt=""></div>
    <div class="body"><div class="t">${esc(it.title)}</div>
    <div class="meta">${it.course ? `<span>${esc(it.course)}</span>` : ''}${it.label ? `<span>${esc(it.label)}</span>` : ''}${it.date ? `<span>📅 ${esc(it.date)}</span>` : ''}${l ? `<span class="pill ${l.cls}">⏰ ${l.txt}</span>` : ''}${it.type && !['notice','timetable'].includes(it.type) && !right ? `<span class="pill blue">${esc(it.type)}</span>` : ''}</div></div>${right}</div>`;
}
const skel = n => `<div class="list">${'<div class="skel"></div>'.repeat(n)}</div>`;
const empty = (msg) => `<div class="empty"><img src="/img/empty_state_800x600.svg" alt=""><p>${esc(msg)}</p></div>`;
const list = (items, msg) => items.length ? `<div class="list">${items.map(card).join('')}</div>` : empty(msg);
const seg = (key, opts) => { const cur = S.seg[key] || opts[0][0]; return `<div class="seg" data-seg="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`; };
const searchBox = () => `<div class="search">🔍<input id="q" placeholder="Search titles, courses…" value="${esc(S.q)}"></div>`;
function syncCard() {
  const ps = (S.data && S.data.state.privateSync) || {};
  const st = { requested: '⏳ Sync requested — waiting for your LMS bot', running: '🔄 Syncing now…', otp_needed: '🔐 OTP needed — check your LMS bot chat', error: '⚠️ Last sync failed' + (ps.message ? ': ' + ps.message : ''), ok: '✅ Synced', idle: 'Not synced yet' }[ps.status] || 'Not synced yet';
  return `<div class="sync"><div class="body"><b>Portal & e-class</b><small>${esc(st)}</small><small>Last synced: ${ago(ps.lastSynced)}</small></div><button class="btn" data-act="sync">${ps.status === 'requested' || ps.status === 'running' ? 'Requested' : 'Sync'}</button></div>`;
}
const newCount = () => Object.values(all()).flat().filter(i => Date.now() - i.ts < 864e5).length;
const deadlines = () => all().eclass.concat(all().portal).filter(i => i.type === 'assignment' && i.due && (left(i.due) || {}).ms > 0).sort((a, b) => parseDate(a.due) - parseDate(b.due));
const timetable = () => all().portal.concat(all().eclass).filter(i => i.type === 'timetable');

const VIEWS = {
  home() {
    const name = (S.data && S.data.me && S.data.me.first_name) || 'there';
    const today = timetable().filter(isToday).sort((a, b) => String(a.start).localeCompare(String(b.start)));
    const dl = deadlines();
    const latest = Object.values(all()).flat().filter(i => i.type === 'notice' || i.type === 'announcement').sort((a, b) => b.ts - a.ts).slice(0, 5);
    const h = new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Seoul' });
    const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    return `<div class="hero"><h1>${greet}, ${esc(name)} 👋</h1><p>${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })}</p><img src="/img/hero_1280x720.svg" alt=""></div>
    <div class="stats"><div class="stat m"><b>${today.length}</b><small>Classes today</small></div><div class="stat a"><b>${dl.length}</b><small>Deadlines</small></div><div class="stat b"><b>${newCount()}</b><small>New (24h)</small></div></div>
    ${syncCard()}
    <h2>Today's classes</h2>${today.length ? `<div class="tt">${today.map((c, i) => `<div class="tm">${esc(c.start || '')}<br>${esc(c.end || '')}</div>${card({ ...c, date: c.room || '' }, i)}`).join('')}</div>` : `<div class="empty">No classes today${timetable().length ? '' : ' (sync your portal to load your timetable)'}.</div>`}
    <h2>Upcoming deadlines <a data-go="eclass">See all</a></h2>${dl.length ? `<div class="list">${dl.slice(0, 4).map(card).join('')}</div>` : '<div class="empty">No upcoming deadlines 🎉</div>'}
    <h2>Latest notices <a data-go="news">See all</a></h2>${list(latest, 'No notices yet. Pull down to refresh.')}`;
  },
  eclass() {
    const s = S.seg.eclass || 'assignment';
    let items = all().eclass.filter(i => s === 'notice' ? i.type === 'notice' || i.type === 'announcement' : i.type === s).filter(match);
    if (s === 'assignment') items.sort((a, b) => (parseDate(a.due) || 9e15) - (parseDate(b.due) || 9e15));
    return syncCard() + seg('eclass', [['assignment', '📝 Assignments'], ['notice', '📣 Notices'], ['grade', '🏅 Grades'], ['attendance', '🗓 Attendance']]) + searchBox() + list(items, 'Nothing here yet. Tap Sync to pull your e-class data.');
  },
  portal() {
    const s = S.seg.portal || 'timetable';
    if (s === 'timetable') {
      const tt = timetable(); const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      const html = days.map(d => { const c = tt.filter(i => String(i.day || '').toLowerCase().startsWith(d) || String(i.day || '').includes(KDAY[d])).sort((a, b) => String(a.start).localeCompare(String(b.start))); return c.length ? `<h2>${d[0].toUpperCase() + d.slice(1)} ${KDAY[d]}${d === todayName() ? ' · Today' : ''}</h2><div class="tt">${c.map((x, i) => `<div class="tm">${esc(x.start || '')}<br>${esc(x.end || '')}</div>${card({ ...x, date: x.room || '' }, i)}`).join('')}</div>` : ''; }).join('');
      return syncCard() + seg('portal', [['timetable', '🕘 Timetable'], ['grade', '🏅 Grades'], ['attendance', '🗓 Attendance'], ['notice', '📣 Notices']]) + (html || empty('No timetable yet. Tap Sync to pull it from the portal.'));
    }
    const items = all().portal.filter(i => s === 'notice' ? i.type === 'notice' || i.type === 'announcement' : i.type === s).filter(match);
    return syncCard() + seg('portal', [['timetable', '🕘 Timetable'], ['grade', '🏅 Grades'], ['attendance', '🗓 Attendance'], ['notice', '📣 Notices']]) + searchBox() + list(items, 'Nothing here yet. Tap Sync to pull your portal data.');
  },
  news() {
    const s = S.seg.news || 'news';
    const lab = [...new Set(all()[s].map(i => i.label).filter(Boolean))];
    const f = S.seg['f_' + s] || 'all';
    const items = all()[s].filter(match).filter(i => f === 'all' || i.label === f);
    return seg('news', [['news', '📢 News'], ['scholar', '🎓 Scholarships'], ['jobs', '💼 Jobs']]) + searchBox() + (lab.length > 1 ? seg('f_' + s, [['all', 'All'], ...lab.map(l => [l, l])]) : '') + list(items, 'No posts yet. Pull down to refresh.');
  },
  settings() {
    const st = (S.data && S.data.state) || { alerts: {} };
    const row = (k, l, sub) => `<div class="row"><div class="l"><img src="/img/${ICON[k]}" alt=""><div>${l}<small>${sub}</small></div></div><button class="sw ${st.alerts[k] !== false ? 'on' : ''}" data-alert="${k}" aria-label="${l}"></button></div>`;
    return `<h2>Updates</h2>
    <div class="row"><div class="l"><div style="font-size:24px">${st.paused ? '⏸' : '▶️'}</div><div>Notifications ${st.paused ? 'paused' : 'on'}<small>Telegram alerts when something new arrives</small></div></div><button class="sw ${st.paused ? '' : 'on'}" data-act="pause"></button></div>
    <h2>Alert sources</h2>${row('eclass', 'E-class', 'Assignments, notices, grades')}${row('portal', 'Portal', 'Timetable, grades, attendance')}${row('news', 'University news', '교내·교외소식, Notice')}${row('scholar', 'Scholarships', '장학정보')}${row('jobs', 'Jobs', '취업정보')}
    <h2>Refresh</h2><div class="row"><div class="l"><div style="font-size:24px">⏰</div><div>On demand<small>Refreshes when you open the app or pull down. Last public check: ${ago(st.lastCheck)}</small></div></div></div>
    ${syncCard()}
    <button class="btn full" data-act="check">🔄 Check university boards now</button>
    <p class="kv" style="text-align:center;margin-top:16px">Private to you · verified by Telegram</p>`;
  },
};

function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  if (S.loading && !S.data) { view.innerHTML = `<div class="skel" style="height:140px;margin-bottom:12px"></div>${skel(5)}`; return; }
  const focus = document.activeElement && document.activeElement.id === 'q' ? document.activeElement.selectionStart : null;
  view.innerHTML = VIEWS[S.view]();
  if (focus != null) { const q = $('#q'); q.focus(); q.setSelectionRange(focus, focus); }
  const st = S.data && S.data.state;
  $('#sub').textContent = st ? (st.paused ? '⏸ Paused · ' : '') + 'Updated ' + ago(st.lastCheck) : '';
  if (tg && tg.BackButton) S.view === 'home' ? tg.BackButton.hide() : tg.BackButton.show();
}

function findItem(key) { const [tab, id] = key.split('::'); return (all()[tab] || []).find(i => i.id === id); }
function openSheet(it) {
  hap('light');
  const l = it.due ? left(it.due) : null;
  $('#sheetBody').innerHTML = `<div style="display:flex;gap:10px;align-items:center"><img src="/img/${ICON[it.tab]}" style="width:44px"><span class="pill blue">${esc(LABEL[it.tab])}${it.type && it.type !== 'notice' ? ' · ' + esc(it.type) : ''}</span></div>
    <h3>${esc(it.title)}</h3>
    ${it.course ? `<div class="kv">📘 ${esc(it.course)}${it.professor ? ' · ' + esc(it.professor) : ''}</div>` : ''}${it.label ? `<div class="kv">🏷 ${esc(it.label)}</div>` : ''}${it.date ? `<div class="kv">📅 ${esc(it.date)}</div>` : ''}${it.room ? `<div class="kv">📍 ${esc(it.room)} ${esc(it.day || '')} ${esc(it.start || '')}–${esc(it.end || '')}</div>` : ''}
    ${it.score ? `<div class="count"><div><b>${esc(it.score)}</b><small>Grade</small></div>${it.credits ? `<div><b>${esc(it.credits)}</b><small>Credits</small></div>` : ''}</div>` : ''}
    ${it.status ? `<div class="kv">Status: <span class="pill">${esc(it.status)}</span></div>` : ''}
    ${l ? `<div class="kv">⏰ Due ${esc(it.due)}</div><div class="count" id="cd">${cd(l)}</div>` : ''}
    ${it.desc ? `<div class="desc">${esc(it.desc)}</div>` : ''}
    ${it.url ? `<button class="btn full" data-open="${esc(it.url)}">🔗 Open</button>` : ''}`;
  $('#sheet').classList.add('open'); $('#sheetBg').classList.add('open');
  clearInterval(openSheet.t); if (l) openSheet.t = setInterval(() => { const n = left(it.due), e = $('#cd'); if (e && n) e.innerHTML = cd(n); }, 30000);
}
const cd = l => l.ms < 0 ? `<div><b style="color:var(--red)">Overdue</b><small>${l.days}d ${l.hrs}h ago</small></div>` : `<div><b>${l.days}</b><small>days</small></div><div><b>${l.hrs}</b><small>hours</small></div><div><b>${l.mins}</b><small>min</small></div>`;
const closeSheet = () => { $('#sheet').classList.remove('open'); $('#sheetBg').classList.remove('open'); clearInterval(openSheet.t); };

// ---------- data ----------
async function load(trigger) {
  S.loading = true; $('#refreshBtn').classList.add('spinning'); render();
  try {
    if (trigger) api('/api/check', { force: trigger === 'force' }).then(r => { if (r && !r.throttled) setTimeout(() => load(false), 9000); }).catch(e => { if (e.status === 503) toast('Board check is not connected yet'); });
    S.data = await api('/api/feed');
  } catch (e) {
    if (e.status === 403) { gate(e.why); return; }
    toast('Could not load: ' + e.message);
  } finally { S.loading = false; $('#refreshBtn').classList.remove('spinning'); }
  render();
}
function gate(why) { $('#nav').style.display = 'none'; view.innerHTML = `<div class="gate"><img src="/img/avatar_640.svg"><h2 style="justify-content:center">Private app</h2><p class="kv">${why === 'not allowed' ? 'This app is private.' : 'Please open this app from the Telegram bot.'}</p></div>`; $('#refreshBtn').classList.remove('spinning'); }

// ---------- events ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-v],[data-go],[data-act],[data-alert],[data-id],[data-open]'); if (!t) return;
  if (t.closest('#nav')) { if (S.view !== t.dataset.v) { hap('sel'); S.view = t.dataset.v; S.q = ''; render(); scrollTo({ top: 0, behavior: 'smooth' }); } return; }
  const sg = t.closest('[data-seg]'); if (sg && t.dataset.v) { hap('sel'); S.seg[sg.dataset.seg] = t.dataset.v; render(); return; }
  if (t.dataset.go) { hap('sel'); S.view = t.dataset.go; render(); scrollTo({ top: 0 }); return; }
  if (t.dataset.id) { const it = findItem(t.dataset.id); if (it) openSheet(it); return; }
  if (t.dataset.open) { hap('medium'); tg && tg.openLink ? tg.openLink(t.dataset.open) : open(t.dataset.open, '_blank'); return; }
  if (t.dataset.alert) { const k = t.dataset.alert; const v = !(S.data.state.alerts[k] !== false); S.data.state.alerts[k] = v; render(); hap('light'); try { const r = await api('/api/state', { alerts: { [k]: v } }); S.data.state = r.state; } catch (er) { toast('Save failed'); S.data.state.alerts[k] = !v; render(); } return; }
  const a = t.dataset.act;
  if (a === 'pause') { const v = !S.data.state.paused; S.data.state.paused = v; render(); hap('medium'); try { S.data.state = (await api('/api/state', { paused: v })).state; toast(v ? '⏸ Notifications paused' : '▶️ Notifications on'); } catch { toast('Save failed'); } render(); }
  if (a === 'sync') { hap('medium'); try { const r = await api('/api/sync', {}); S.data.state.privateSync = r.privateSync; hap('ok'); toast('Sync requested'); } catch { hap('error'); toast('Sync request failed'); } render(); }
  if (a === 'check') { hap('medium'); toast('Checking boards…'); load('force'); }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; clearTimeout(S.qt); S.qt = setTimeout(render, 120); } });
$('#sheetBg').onclick = closeSheet;
$('#refreshBtn').onclick = () => { hap('medium'); load('force'); };
// pull to refresh
(() => { let y0 = null, d = 0; const p = $('#ptr');
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && !$('#sheet').classList.contains('open') ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 == null) return; d = Math.max(0, Math.min(90, e.touches[0].clientY - y0)); p.style.height = d * .7 + 'px'; }, { passive: true });
  addEventListener('touchend', () => { if (y0 != null && d > 70) { hap('medium'); load('force'); } p.style.height = 0; y0 = null; d = 0; });
})();

// ---------- boot ----------
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('bg_color'); tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch {} tg.BackButton && tg.BackButton.onClick(() => { if ($('#sheet').classList.contains('open')) closeSheet(); else { S.view = 'home'; render(); } }); }
setInterval(() => { if (!$('#sheet').classList.contains('open') && S.data && document.activeElement.id !== 'q') render(); }, 60000);
if (!initData && !DEMO) gate(); else load(true);

// ---------- demo data (?demo=1, no server calls) ----------
function demoApi(path, body) {
  const now = Date.now(), d = n => new Date(now + n * 864e5).toISOString().slice(0, 16).replace('T', ' ');
  const day = todayName();
  window.__demo = window.__demo || { state: { paused: false, alerts: { news: true, scholar: true, jobs: true, eclass: true, portal: true }, lastCheck: new Date(now - 5 * 6e4).toISOString(), privateSync: { status: 'ok', lastSynced: new Date(now - 36e5).toISOString() } }, me: { first_name: 'Ali' }, items: {
    news: [{ tab: 'news', id: 'n1', title: '네트워크 장비 업데이트에 따른 교내 IT 웹 서비스 일시 중단 안내', label: 'Campus notices', date: '2026-11-02', url: 'https://kscms.ks.ac.kr', ts: now - 3e6, type: 'notice' }, { tab: 'news', id: 'n2', title: '2026 Global Week festival', label: 'Notice (EN)', date: '2026-11-01', ts: now - 9e7, type: 'notice' }],
    scholar: [{ tab: 'scholar', id: 's1', title: '2027-1학기 국가장학금 1차 신청 안내', label: 'Scholarships', date: '2026-11-03', ts: now - 2e6, type: 'notice' }],
    jobs: [{ tab: 'jobs', id: 'j1', title: '부산 청년 일자리 박람회 참가자 모집', label: 'Jobs', date: '2026-10-30', ts: now - 3e8, type: 'notice' }],
    eclass: [{ tab: 'eclass', id: 'e1', type: 'assignment', title: 'Report #3: Data Structures', course: 'Data Structures', due: d(0.4), desc: 'Submit a PDF on e-class.', ts: now - 5e6 }, { tab: 'eclass', id: 'e2', type: 'assignment', title: 'Quiz 5', course: 'Linear Algebra', due: d(2.5), ts: now - 6e6 }, { tab: 'eclass', id: 'e3', type: 'grade', title: 'Midterm', course: 'Data Structures', score: 'A0', ts: now - 9e6 }, { tab: 'eclass', id: 'e4', type: 'attendance', title: 'Week 9', course: 'Linear Algebra', status: '출석', ts: now - 9e6 }, { tab: 'eclass', id: 'e5', type: 'notice', title: 'Room change next week', course: 'Data Structures', date: '2026-11-03', ts: now - 1e6 }],
    portal: [{ tab: 'portal', id: 'p1', type: 'timetable', title: 'Data Structures', day, start: '09:00', end: '10:15', room: '9-301', ts: now }, { tab: 'portal', id: 'p2', type: 'timetable', title: 'Linear Algebra', day, start: '13:30', end: '14:45', room: '3-204', ts: now }, { tab: 'portal', id: 'p3', type: 'grade', title: 'Korean Language II', score: 'A+', credits: '3', ts: now - 1e9 }] } };
  const D = window.__demo;
  if (path === '/api/feed') return Promise.resolve(JSON.parse(JSON.stringify(D)));
  if (path === '/api/state') { if (typeof body.paused === 'boolean') D.state.paused = body.paused; Object.assign(D.state.alerts, body.alerts || {}); return Promise.resolve({ ok: true, state: JSON.parse(JSON.stringify(D.state)) }); }
  if (path === '/api/sync') { D.state.privateSync = { ...D.state.privateSync, status: 'requested' }; return Promise.resolve({ ok: true, privateSync: D.state.privateSync }); }
  if (path === '/api/check') return Promise.resolve({ ok: true, throttled: true });
}
})();
