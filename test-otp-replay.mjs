// replays the 15:00-15:04 KST Nov 4 trail: otp 204 -> eclass callback 200 -> canvas from_cc 200 (top-level, no hop) -> lms asks 2FA again
import { eclassSubmitOtp, fromCcHop, redact } from './ks.js';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok', m); };
const H = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html', ...h } });
const calls = [];
globalThis.fetch = async (u, o) => { u = String(u); calls.push((o?.method || 'GET') + ' ' + u);
  if (u.includes('/google2fa/authenticate')) return new Response(null, { status: 204 });
  if (u.includes('eclass.ks.ac.kr/google2fa/login/callback')) return H('<script>let url = "https://canvas.ks.ac.kr/learningx/login/from_cc?result=Od%2Fx";</script>');
  if (u.includes('/learningx/login/from_cc')) return H('<form id="f" method="post" action="/login/canvas"><input name="pseudonym_session[unique_id]" value="a1"><input name="token" value="SECRET"></form><script>document.getElementById("f").submit()</script>');
  if (u === 'https://canvas.ks.ac.kr/login/canvas') return H('', 302, { location: 'https://canvas.ks.ac.kr/', 'set-cookie': '_normandy_session=s1; path=/' });
  if (u === 'https://canvas.ks.ac.kr/') return H('<html>dashboard</html>');
  return H('', 404); };
const r = await eclassSubmitOtp({ result: 'R', user_login: 'u', catalog_url: 'https://eclass.ks.ac.kr', from: 'cc', jar: [] }, '123456');
ok(r.ok && !r.again, 'no second prompt after from_cc');
ok(calls.some(c => c === 'POST https://canvas.ks.ac.kr/login/canvas'), 'from_cc form followed (previously chain stopped at from_cc)');
ok(r.jar.get('_normandy_session', 'canvas.ks.ac.kr') === 's1', 'canvas session cookie stored');
ok(!/SECRET/.test(r.fromCc) && /from_cc/.test(r.fromCc), 'from_cc captured redacted');
ok(fromCcHop({ url: 'https://canvas.ks.ac.kr/x', text: '<script>top.location.href = "/y"</script>' }).url === 'https://canvas.ks.ac.kr/y', 'top.location hop');
ok(redact('a?result=abc&b=1') === 'a?result=…&b=1', 'redact');
// worker: lms step hitting 2FA again after second code stops with step name
const { continueEclass } = await import('./worker.js');
const kv = new Map(); const env = { KV: { get: async (k, t) => kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null, put: async (k, v) => kv.set(k, v), delete: async k => kv.delete(k) } };
globalThis.fetch = async (u) => { u = String(u); if (u.includes('/api/v1/users/self')) return new Response('', { status: 401 });
  if (!u.includes('google2fa/callback')) return H('', 302, { location: 'https://canvas.ks.ac.kr/learningx/google2fa/callback' });
  return H('<div id="g" data-result="N" data-user_login="u"></div>', 200); };
kv.set('eclass:flow', JSON.stringify({ stage: 'lms', jar: [], second: true }));
let x = await continueEclass(env, 'https://x'); const st = JSON.parse(kv.get('state') || '{}');
ok(!x.ok && /step lms/.test(x.error) && !kv.has('eclass:pending') && !kv.has('eclass:flow'), 'second-code loop stopped at lms');
ok(/stopped at step "lms"/.test(st.privateSync?.message || ''), 'clear error with step name');
kv.clear(); kv.set('eclass:flow', JSON.stringify({ stage: 'lms', jar: [] }));
x = await continueEclass(env, 'https://x'); ok(x.again && JSON.parse(kv.get('eclass:pending')).second, 'first time: one more code prompt allowed once');
// 19:20 KST Nov 4: from_cc ships an RSA-encrypted password + private key; JS decrypts into the hidden password field. We POSTed it empty -> /login/canvas 400
{ const fs = await import('node:fs'); const html = fs.readFileSync(new URL('./fixtures/from_cc_crypt.html', import.meta.url), 'utf8');
  const h = fromCcHop({ url: 'https://canvas.ks.ac.kr/learningx/login/from_cc?result=x', text: html }); const p = new URLSearchParams(h.body);
  ok(h.method === 'POST' && h.url === 'https://canvas.ks.ac.kr/login/canvas', 'from_cc crypt form posts to /login/canvas');
  ok(p.get('pseudonym_session[password]') === 'Pa$$w0rd!한', 'password decrypted (PKCS#1 v1.5) into form');
  ok(p.get('pseudonym_session[unique_id]') === '2020' && p.get('utf8') === '✓', 'other fields kept');
  const red = redact(html); ok(!/PRIVATE KEY-----M/.test(red) && !red.includes(html.match(/loginCryption\("([^"]+)/)[1]), 'redact strips key + ciphertext');
}
