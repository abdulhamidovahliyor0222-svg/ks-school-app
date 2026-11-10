// i18n gate: run before every deploy (npm run check:i18n, also part of npm test).
// Fails on: missing/extra keys, placeholder or plural-variable mismatch, unbalanced ICU braces,
// Russian plurals without one/few/many/other, Uzbek o'/g' written without U+02BB, bot text over Telegram limits,
// t('key') calls in code with no English entry, and a stale public/locales.js.
import fs from 'node:fs';
import { buildLocalesJs } from './build-locales.mjs';
import '../public/i18n.js';
const KSI = globalThis.KSI;
const root = new URL('../', import.meta.url);
const L = {}; for (const l of ['en', 'uz', 'ru']) L[l] = KSI.flatten(JSON.parse(fs.readFileSync(new URL(`locales/${l}.json`, root), 'utf8')));
const errs = [], warn = [];
const keys = l => new Set(Object.keys(L[l]));
for (const l of ['uz', 'ru']) {
  for (const k of keys('en')) if (!(k in L[l])) errs.push(`${l}: missing key ${k}`);
  for (const k of keys(l)) if (!(k in L.en)) errs.push(`${l}: extra key ${k}`);
}
const balanced = s => { let d = 0; for (const c of s) { if (c === '{') d++; else if (c === '}') { d--; if (d < 0) return false; } } return d === 0; };
// Collect simple {name} placeholders and plural variables (names only; branch text is free).
function vars(s) {
  const out = new Set(); let i = 0;
  while (i < s.length) {
    if (s[i] !== '{') { i++; continue; }
    let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (d === 0) break; } }
    const inner = s.slice(i + 1, j); const m = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(inner);
    if (m) { out.add(m[1] + ':plural'); for (const v of vars(m[2].replace(/^[^{]*/, ''))) out.add(v); }
    else if (/^\s*\w+\s*$/.test(inner)) out.add(inner.trim());
    else for (const v of vars(inner)) out.add(v); // branch bodies
    i = j + 1;
  }
  return out;
}
const pluralCats = s => { const m = /\{\s*\w+\s*,\s*plural\s*,([\s\S]*)\}/.exec(s); if (!m) return null; return new Set([...m[1].matchAll(/(?:^|\})\s*(=?\w+)\s*\{/g)].map(x => x[1])); };
for (const k of Object.keys(L.en)) {
  for (const l of ['en', 'uz', 'ru']) {
    const s = L[l][k]; if (s == null) continue;
    if (!balanced(s)) errs.push(`${l}: unbalanced braces in ${k}`);
    if (!s.trim()) errs.push(`${l}: empty string ${k}`);
  }
  const ve = [...vars(L.en[k])].sort().join(',');
  for (const l of ['uz', 'ru']) { if (L[l][k] == null) continue; const vl = [...vars(L[l][k])].sort().join(','); if (vl !== ve) errs.push(`${l}: placeholder mismatch in ${k}: en {${ve}} vs ${l} {${vl}}`); }
  const pc = pluralCats(L.ru[k] || '');
  if (pc) for (const c of ['one', 'few', 'many', 'other']) if (!pc.has(c)) errs.push(`ru: plural ${k} lacks "${c}"`);
  const pe = pluralCats(L.en[k] || ''); if (pe && !pe.has('other')) errs.push(`en: plural ${k} lacks "other"`);
  const pu = pluralCats(L.uz[k] || ''); if (pu && !pu.has('other')) errs.push(`uz: plural ${k} lacks "other"`);
  const u = L.uz[k] || '';
  if (/[oOgG]['‘’`ʼ]/.test(u)) errs.push(`uz: ${k} writes oʻ/gʻ without U+02BB: ${JSON.stringify(u.match(/.{0,8}[oOgG]['‘’`ʼ].{0,4}/)[0])}`);
  if (/[a-zʻ]'[a-z]/i.test(u)) errs.push(`uz: ${k} uses an ASCII apostrophe (use ʼ U+02BC or ʻ U+02BB)`);
}
// Telegram limits count UTF-16 code units.
for (const l of ['en', 'uz', 'ru']) {
  const lim = [['bot.short', 120], ['bot.description', 512], ['bot.start', 1024], ['bot.startInvited', 1024], ['bot.cmdStart', 256], ['bot.cmdDelete', 256]];
  for (const [k, max] of lim) { const n = (L[l][k] || '').length; if (n > max) errs.push(`${l}: ${k} is ${n} > ${max} UTF-16 units`); }
}
// Every t('key') used in code must exist in English.
const used = new Set();
for (const f of ['public/app.js', 'worker.js', 'referrals.js', 'names.js']) {
  let src = ''; try { src = fs.readFileSync(new URL(f, root), 'utf8'); } catch { continue; }
  for (const m of src.matchAll(/\b(?:t|tt|T|tl|tx)\(\s*'([a-z]\w*(?:\.\w+)+)'/g)) used.add(m[1]);
}
for (const k of used) if (!(k in L.en)) errs.push(`code: t('${k}') has no English entry`);
// The generated client bundle must match the sources.
let gen = ''; try { gen = fs.readFileSync(new URL('public/locales.js', root), 'utf8'); } catch {}
if (gen !== buildLocalesJs()) errs.push('public/locales.js is stale: run node scripts/build-locales.mjs');
// The core never returns a raw key.
const t = KSI.create({ en: JSON.parse(fs.readFileSync(new URL('locales/en.json', root), 'utf8')) }, 'ru');
if (t.t('does.not.exist') !== '') errs.push('core: missing key returned something other than ""');
const unused = Object.keys(L.en).filter(k => !used.has(k) && !k.startsWith('bot.') && !k.startsWith('notify.'));
console.log(`i18n: ${Object.keys(L.en).length} keys × 3 languages (en, uz, ru); ${used.size} keys referenced in code; ${unused.length} not referenced by name (dynamic or reserved).`);
for (const l of ['en', 'uz', 'ru']) console.log(`  ${l}: bot.short ${L[l]['bot.short'].length}/120 · bot.description ${L[l]['bot.description'].length}/512 · bot.start ${L[l]['bot.start'].length}/1024`);
if (errs.length) { console.error('i18n check FAILED:\n  ' + errs.join('\n  ')); process.exit(1); }
console.log('i18n check passed: no missing/extra keys, placeholders and plurals match, Uzbek apostrophes OK, client bundle fresh.');
