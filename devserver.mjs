// local-only static server: public/ + /fixture.json from fixtures/real.json (not deployed)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); const f = u === '/fixture.json' ? 'fixtures/real.json' : path.join(process.env.ROOT || 'public', u === '/' ? 'index.html' : path.normalize(u).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(+process.env.PORT || 8788);
