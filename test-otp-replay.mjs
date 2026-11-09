// Replays the 15:00-15:04 KST Nov 4 trail: otp 204 -> eclass callback -> canvas from_cc (top-level) -> 2FA again.
// The RSA from_cc fixture is generated locally (never a real credential) and the portal/Canvas are mocked.
import crypto from 'node:crypto';
import { eclassSubmitOtp, fromCcHop, redact } from './ks.js';
import { continueEclass } from './worker.js';
import { UserStore } from './store.js';
import { makeD1, makeKV } from './d1mock.mjs';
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
ok(calls.some(c => c === 'POST https://canvas.ks.ac.kr/login/canvas'), 'from_cc form followed (previously the chain stopped at from_cc)');
ok(r.jar.get('_normandy_session', 'canvas.ks.ac.kr') === 's1', 'canvas session cookie stored');
ok(!/SECRET/.test(r.fromCc) && /from_cc/.test(r.fromCc), 'from_cc captured redacted');
ok(fromCcHop({ url: 'https://canvas.ks.ac.kr/x', text: '<script>top.location.href = "/y"</script>' }).url === 'https://canvas.ks.ac.kr/y', 'top.location hop');
ok(redact('a?result=abc&b=1') === 'a?result=…&b=1', 'redact');

// worker: lms step hitting 2FA again after the second code stops with the step name
const env = { DB: makeD1(), KV: makeKV(), CRED_KEY: Buffer.from('c'.repeat(32)).toString('base64'), SESSION_SECRET: 'sess-for-tests', SID_HASH_KEY: 'sid-hash-key-for-tests', PW_FP_KEY: 'pw-fp-key-for-tests', AI: { run: async () => ({ response: 'x' }) } };
const us = new UserStore(env, '6001');
globalThis.fetch = async (u) => { u = String(u); if (u.includes('/api/v1/users/self')) return new Response('', { status: 401 });
  if (!u.includes('google2fa/callback')) return H('', 302, { location: 'https://canvas.ks.ac.kr/learningx/google2fa/callback' });
  return H('<div id="g" data-result="N" data-user_login="u"></div>', 200); };
await us.put('eclass:flow', JSON.stringify({ stage: 'lms', jar: [], second: true }));
let x = await continueEclass(env, us, '6001', 'https://x'); const st = await us.get('state', 'json');
ok(!x.ok && /step lms/.test(x.error) && !(await us.get('eclass:pending')) && !(await us.get('eclass:flow')), 'second-code loop stopped at lms');
ok(/stopped at step "lms"/.test((st.privateSync || {}).message || ''), 'clear error with the step name');
await us.delete('eclass:flow'); await us.put('eclass:flow', JSON.stringify({ stage: 'lms', jar: [] }));
x = await continueEclass(env, us, '6001', 'https://x'); ok(x.again && (await us.get('eclass:pending', 'json')).second, 'first time: one more code prompt allowed once');

// 19:20 KST Nov 4: from_cc ships an RSA-encrypted password + private key; the page JS decrypts it into the hidden field.
{
  const pw = 'Pa$$w0rd!한';
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const enc = crypto.publicEncrypt({ key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(pw, 'utf8')).toString('base64');
  const pem = privateKey.export({ type: 'pkcs1', format: 'pem' }).replace(/\n/g, '\\n');
  const html = `<form id="f" method="post" action="/login/canvas"><input name="pseudonym_session[unique_id]" value="2020"><input name="utf8" value="✓"></form><script>var a = loginCryption("${enc}", "${pem}"); document.getElementById("f").submit()</script>`;
  const h = fromCcHop({ url: 'https://canvas.ks.ac.kr/learningx/login/from_cc?result=x', text: html }); const p = new URLSearchParams(h.body);
  ok(h.method === 'POST' && h.url === 'https://canvas.ks.ac.kr/login/canvas', 'from_cc crypt form posts to /login/canvas');
  ok(p.get('pseudonym_session[password]') === pw, 'password decrypted (PKCS#1 v1.5) into the form');
  ok(p.get('pseudonym_session[unique_id]') === '2020' && p.get('utf8') === '✓', 'other fields kept');
  const red = redact(html); ok(!/PRIVATE KEY-----M/.test(red) && !red.includes(enc), 'redact strips key + ciphertext');
}
console.log('all replay checks passed');
