// Stuck e-class step: fixStale window is 10 min, and Retry on eclass_loading resumes runContinue (not /api/sync).
import fs from 'node:fs';
import { fixStale } from './worker.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } };
const mk = ago => ({ privateSync: { status: 'eclass_loading', message: 'Loading assignments…', updatedAt: new Date(Date.now() - ago).toISOString() } });

console.log('\n# fixStale window');
ok(fixStale(mk(5 * 60e3)).privateSync.status === 'eclass_loading', 'eclass_loading 5 min old stays loading');
ok(fixStale(mk(11 * 60e3)).privateSync.status === 'error', 'eclass_loading 11 min old becomes error');
ok(fixStale(mk(30 * 60e3)).privateSync.status === 'error', 'eclass_loading 30 min old (was kept for 75) becomes error');

console.log('\n# Retry resumes the flow');
const app = fs.readFileSync('public/app.js', 'utf8');
const rc = app.slice(app.indexOf('async function runContinue('), app.indexOf('async function load('));
ok(/finally \{ contRun = false; \}/.test(rc), 'runContinue always clears contRun in finally');
ok(/noFlow/.test(rc) && /r\.done && r\.status === 'eclass_loading'/.test(rc), 'runContinue reports when the server has no flow');
const i = app.indexOf("if (a === 'sync') {"), h = app.slice(i, i + 700);
const resume = h.indexOf("status === 'eclass_loading'"), legacy = h.indexOf("api('/api/sync'");
ok(resume > 0 && legacy > resume, 'Retry checks eclass_loading before calling /api/sync');
ok(/contRun = false;[^]*runContinue\(\)/.test(h.slice(resume, legacy)) && /S\.syncStart = null; S\.syncPct = 0;/.test(h), 'Retry resets contRun, syncStart, syncPct and calls runContinue');
ok(/noFlow/.test(h.slice(resume, legacy)), 'with no flow, Retry falls through to the existing /api/sync path');
