// Fails when an asset stamp in the shell no longer matches the file on disk (run `npm run stamp` to fix).
import fs from 'node:fs';
import { assetHash, ASSETS, TARGETS } from './scripts/stamp-assets.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

let checked = 0;
for (const t of TARGETS) {
  const src = fs.readFileSync(t, 'utf8');
  for (const a of ASSETS) {
    const re = new RegExp('\\/' + a.replace(/\./g, '\\.') + '\\?v=([0-9a-f]{10})', 'g');
    for (const m of src.matchAll(re)) {
      checked++;
      ok(m[1] === assetHash(a), `${t}: /${a}?v=${m[1]} matches the file hash ${assetHash(a)}`);
    }
  }
}

const html = fs.readFileSync('public/index.html', 'utf8');
const app = fs.readFileSync('public/app.js', 'utf8');
ok(!/\/faculty-data\.js/.test(html), 'index.html does not block first paint on faculty-data.js');
ok(new RegExp('/faculty-data\\.js\\?v=' + assetHash('faculty-data.js')).test(app), 'app.js loads faculty-data.js with its current hash');
ok(checked >= ASSETS.length, `every shell asset is referenced with a content hash (${checked} stamps)`);

if (!process.exitCode) console.log('stamps OK');
