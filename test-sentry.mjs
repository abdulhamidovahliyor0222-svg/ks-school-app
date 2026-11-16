// Sentry privacy: events must never carry passwords, OTP codes, Telegram ids, headers, cookies, bodies or query strings.
// Offline only: no network, no DSN. Also checks that the Worker still serves requests with Sentry wrapped around it.
import w from './worker.js';
import { scrubEvent, scrubTransaction, scrubText, sentryOptions } from './sentry.js';
import { makeD1, makeKV } from './d1mock.mjs';

const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

// A login-failure event as the SDK would build it.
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

const tx = scrubTransaction({ request: { url: 'https://ks.example/api/me?uid=6001234567', headers: { cookie: 'x' } }, user: { id: '1' } });
ok(!JSON.stringify(tx).includes('6001234567') && !tx.user && !tx.request.headers, 'transactions carry no query, headers or user');
ok(scrubText('code 654321 id 123456789') === 'code [code] id [id]', 'scrubText redacts 6-digit codes and long ids');

ok(sentryOptions({}).dsn === undefined, 'no SENTRY_DSN secret = Sentry stays off');
ok(sentryOptions({ SENTRY_DSN: 'https://k@o1.ingest.sentry.io/1' }).dsn === 'https://k@o1.ingest.sentry.io/1', 'DSN comes from the secret');
const o = sentryOptions({});
ok(o.sendDefaultPii === false && o.tracesSampleRate <= 0.1 && o.beforeBreadcrumb() === null, 'defaults: no PII, low sampling, no breadcrumbs');

// The wrapped Worker still works without a DSN.
const env = { DB: makeD1(), KV: makeKV(), BOT_TOKEN: '123:T', SESSION_SECRET: 's', APP_ORIGIN: 'https://ks.example' };
const h = await w.fetch(new Request('https://ks.example/health'), env, { waitUntil() {}, passThroughOnException() {} });
ok(h.status === 200, 'Worker answers /health with Sentry wrapped and no DSN');

console.log(process.exitCode ? 'FAILED' : 'OK');
