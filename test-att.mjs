import './public/logic.js'; const L = globalThis.KSL;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const c = L.attCounts('present 25 · late 1 · left early 0 · absent 1');
ok(c && c.present === 25 && c.total === 27, 'parse counts');
const items = [{ tab: 'portal', type: 'attendance', title: 'HRM', course: 'HRM', status: 'present 25 · late 1 · left early 0 · absent 1' }, { tab: 'portal', type: 'attendance', title: 'Stats', course: 'Stats', status: 'present 10 · late 0 · left early 0 · absent 0' }];
const P = L.performance(items);
ok(Math.abs(P.attAvg - 35 / 37 * 100) < 0.01, 'overall = present/total ' + (P.attAvg && P.attAvg.toFixed(1)));
