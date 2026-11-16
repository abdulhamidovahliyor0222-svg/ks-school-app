// Rewrites every local asset reference (?v=...) to the first 10 hex chars of the file's sha256, so public/_headers
// can cache those files for a year: a changed file gets a new URL, an unchanged one keeps its cache.
import fs from 'node:fs';
import crypto from 'node:crypto';

const root = new URL('../', import.meta.url);
const rel = p => new URL(p, root);

export const ASSETS = ['tokens.css', 'app.css', 'locales.js', 'i18n.js', 'logic.js', 'faculty.js', 'faculty-data.js', 'demo.js', 'app.js'];
// index.html is served no-store and app.js builds the faculty-data URL; worker.js has one stylesheet link on the share page.
export const TARGETS = ['public/index.html', 'public/app.js', 'worker.js'];

export function assetHash(name) {
  return crypto.createHash('sha256').update(fs.readFileSync(rel('public/' + name))).digest('hex').slice(0, 10);
}

export function stampSource(src, hashes) {
  let out = src;
  for (const a of ASSETS) {
    const re = new RegExp('(\\/' + a.replace(/\./g, '\\.') + '\\?v=)[0-9a-f]{7,40}', 'g');
    out = out.replace(re, '$1' + hashes.get(a));
  }
  return out;
}

export function stampAll() {
  const changed = new Set();
  // app.js carries a stamp and is itself stamped in index.html, so a second pass settles that dependency.
  for (let pass = 0; pass < 3; pass++) {
    let touched = false;
    const hashes = new Map(ASSETS.map(a => [a, assetHash(a)]));
    for (const t of TARGETS) {
      const p = rel(t);
      const src = fs.readFileSync(p, 'utf8');
      const out = stampSource(src, hashes);
      if (out !== src) { fs.writeFileSync(p, out); changed.add(t); touched = true; }
    }
    if (!touched) break;
  }
  return [...changed];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const changed = stampAll();
  console.log(changed.length ? 'stamped ' + changed.join(', ') : 'asset stamps already current');
}
