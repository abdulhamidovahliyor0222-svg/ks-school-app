// Sentry privacy and wiring: events must never carry passwords, OTP codes, Telegram ids or the bot token,
// headers, cookies, bodies or query strings. Offline only: fetch is mocked, no real DSN, no network.
import w from './worker.js';
import { scrubEvent, scrubText, setSentryDsn, captureError, captureMessage, flushSentry } from './sentry.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// 1. Scrubbing a login-failure event as it would be built.
const ev = scrubEvent({
  message: 'login failed userPass=hunter2secret&x=1 for 6001234567',
  exception: { values: [{ type: 'Error', value: 'step lms: otp 123456 rejected, password: s3cret!, Authorization: Bearer abc.def.ghi' }] },
  request: { method: 'POST', url: 'https://ks.example/api/login?uid=6001234567&x=1', data: '{"id":"20230001","password":"hunter2"}', headers: { 'x-init-data': 'user=%7B%22id%22', cookie: 'a=b', authorization: 'Bearer zzz' }, cookies: { a: 'b' }, query_string: 'uid=6001234567' },
  user: { id: '6001234567', ip_address: '1.2.3.4' },
  extra: { body: 'password=hunter2' },
  breadcrumbs: [{ message: 'fetch https://portal/login?pw=hunter2' }],
  tags: { where: 'fetch', route: '/api/login' },
});
const dump = JSON.stringify(ev);
ok(!/hunter2|s3cret|abc\.def|123456|6001234567|1\.2\.3\.4|zzz|20230001/.test(dump), 'no password, code, id, token or IP survives scrubEvent');
ok(ev.request.url === '/api/login' && ev.request.method === 'POST', 'request keeps method and bare path only');
ok(!ev.request.data && !ev.request.headers && !ev.request.cookies && !ev.request.query_string, 'request body, headers, cookies and query are gone');
ok(!ev.user && !ev.extra && ev.breadcrumbs.length === 0, 'user, extra and breadcrumbs are dropped');
ok(ev.tags.route === '/api/login', 'safe tags are kept');
ok(scrubText('code 654321 id 123456789') === 'code [code] id [id]', 'scrubText redacts 6-digit codes and long ids');
ok(scrubText('login with password hunter2 and otp 555111') === 'login with password [redacted] and otp [redacted]', 'free-text password and otp values are redacted');

// 2. Telegram bot token in URLs (outbound Bot API calls) never reaches an event.
const tokEv = scrubEvent({ message: 'fetch https://api.telegram.org/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/sendMessage failed', exception: { values: [{ type: 'Error', value: 'url bot987654321:ZZZ_abc-DEF/getMe' }] } });
const tokDump = JSON.stringify(tokEv);
ok(!/AAHdqTcvCH1|ZZZ_abc|123456789:|987654321:/.test(tokDump) && tokDump.includes('bot[redacted]'), 'Telegram bot token is redacted from messages');

// 3. Reporter: off without a DSN, and what it sends with one (fetch mocked).
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => { sent.push({ url: String(url), init }); return new Response('{}'); };
try {
  setSentryDsn('');
  await captureError(new Error('no dsn'), { where: 'test' });
  ok(sent.length === 0, 'no SENTRY_DSN = nothing is sent');

  setSentryDsn('https://testkey123@o1.ingest.sentry.io/4512439465017344');
  const err = new Error('login failed for 6001234567 with password hunter2 at bot987654321:ZZZ_abc-DEF');
  err.stack = 'Error: x\n    at login (/app/worker.js:10:5)\n    at handle (/app/worker.js:20:3)';
  await captureError(err, { where: 'fetch', route: '/api/login' });
  await captureMessage('sync error: Portal sync failed 654321', 'warning', { where: 'sync' });
  ok(sent.length === 2, 'with a DSN, each report is one POST to the envelope endpoint');
  ok(sent[0].url === 'https://o1.ingest.sentry.io/api/4512439465017344/envelope/', 'envelope goes to the project endpoint from the DSN');
  ok(/sentry_key=testkey123/.test(sent[0].init.headers['x-sentry-auth']), 'public key is sent in the auth header');
  const body = sent[0].init.body;
  ok(!/hunter2|6001234567|987654321|ZZZ_abc/.test(body), 'error envelope has no password, id or bot token');
  const lines = body.trim().split('\n');
  const event = JSON.parse(lines[2]);
  ok(lines.length === 3 && JSON.parse(lines[1]).type === 'event', 'envelope is header, item header and event');
  ok(event.exception.values[0].type === 'Error' && event.exception.values[0].stacktrace.frames.length === 2, 'stack frames are kept (file and line only)');
  ok(event.contexts.runtime.name === 'cloudflare' && event.tags.route === '/api/login', 'runtime and safe tags are set');
  ok(!('request' in event) && !('user' in event) && !('extra' in event), 'no request, user or extra data in the envelope');
  ok(JSON.parse(sent[1].init.body.trim().split('\n')[2]).level === 'warning', 'handled sync problem is sent as a warning');
  ok(!sent[1].init.body.includes('654321'), 'the 6-digit code in a sync message is redacted');
  ok(!!sent[0].init.signal, 'every send has a timeout signal');
  await captureMessage('sync error: repeat me', 'warning', { where: 'sync' });
  await captureMessage('sync error: repeat me', 'warning', { where: 'sync' });
  ok(sent.length === 3, 'the same handled problem is sent at most once per 10 minutes (one send for two identical calls)');
  let slowDone = false;
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), init }); await new Promise(r => setTimeout(r, 50)); slowDone = true; return new Response('{}'); };
  captureMessage('sync error: flush me', 'warning', { where: 'sync' });
  await flushSentry();
  ok(slowDone, 'flushSentry waits for a send that is still in flight');
} finally {
  globalThis.fetch = realFetch;
  setSentryDsn('');
}

// 4. The Worker still serves requests with the reporter wired in.
const env = { DB: makeD1(), KV: makeKV(), BOT_TOKEN: '123:T', SESSION_SECRET: 's', APP_ORIGIN: 'https://ks.example' };
const h = await w.fetch(new Request('https://ks.example/health'), env, { waitUntil() {}, passThroughOnException() {} });
ok(h.status === 200, 'Worker answers /health with the reporter wired in and no DSN');

console.log(process.exitCode ? 'FAILED' : 'OK');
