// Sentry error reporting for the Worker, without the @sentry/cloudflare SDK (its OpenTelemetry deps add ~480 KiB to the bundle).
// It sends one error envelope per error straight to Sentry's ingest API. Errors only: no traces, no breadcrumbs.
// Privacy first: this app handles student portal passwords, e-class one-time codes, Telegram ids and the bot token.
// No SENTRY_DSN secret = nothing is sent (tests, local dev, and any deploy before the secret is set).

const REDACTIONS = [
  [/userPass=[^&\s"']*/gi, 'userPass=[redacted]'],
  [/\b(password|passwd|passcode|otp|pin)\s+[^\s\[]+/gi, '$1 [redacted]'],  // free text: 'password hunter2'
  [/bot\d+:[A-Za-z0-9_-]+/g, 'bot[redacted]'],  // Telegram bot token, e.g. in api.telegram.org/bot<token>/method
  [/(password|passwd|pw|otp|token|secret|authorization|cookie|x-init-data|x-session)(["']?\s*[:=]\s*)(?:Bearer\s+)?[^\s,&"'}]+/gi, '$1$2[redacted]'],
  [/\bBearer\s+[A-Za-z0-9._~+\/=-]+/g, 'Bearer [redacted]'],
  [/\b\d{6}\b/g, '[code]'],       // e-class / Google Authenticator codes
  [/\b\d{7,}\b/g, '[id]'],        // Telegram user ids, long student numbers
];

export function scrubText(s) {
  if (typeof s !== 'string') return s;
  let out = s;
  for (const [re, rep] of REDACTIONS) out = out.replace(re, rep);
  return out.slice(0, 500);
}

// Runs on every event before it is sent. Removes request data entirely, then redacts the text that remains.
export function scrubEvent(event) {
  if (!event) return event;
  if (event.request) {
    let path = '';
    try { path = new URL(event.request.url).pathname; } catch {}
    event.request = { method: event.request.method, url: path || undefined };
  }
  delete event.user;
  delete event.server_name;
  delete event.extra;
  event.breadcrumbs = [];
  if (event.message) event.message = scrubText(event.message);
  const vals = event.exception && event.exception.values;
  if (Array.isArray(vals)) for (const v of vals) { if (v) v.value = scrubText(v.value); }
  if (event.tags) for (const k of Object.keys(event.tags)) event.tags[k] = scrubText(String(event.tags[k]));
  return event;
}

// Set once per request or cron run from env.SENTRY_DSN. Empty = Sentry off.
let dsn = '';
export function setSentryDsn(value) { dsn = typeof value === 'string' ? value.trim() : ''; }

function parseDsn(s) {
  const m = /^https:\/\/([^@\s]+)@([^/\s]+)\/(\d+)$/.exec(s || '');
  return m ? { key: m[1], host: m[2], projectId: m[3] } : null;
}

// Stack lines to Sentry frames, oldest first. File names and line numbers only, never locals or arguments.
function frames(err) {
  return String((err && err.stack) || '').split('\n').slice(1, 30).map(l => {
    const m = /at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(l.trim());
    return m ? { function: scrubText(m[1] || '<anonymous>'), filename: m[2], lineno: +m[3], colno: +m[4], in_app: !/node_modules/.test(m[2]) } : null;
  }).filter(Boolean).reverse();
}

function build(level, extra, tags) {
  return scrubEvent({
    event_id: globalThis.crypto.randomUUID().replace(/-/g, ''),
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level,
    environment: 'production',
    logger: 'ks-school-app',
    contexts: { runtime: { name: 'cloudflare' } },
    tags: { ...tags },
    ...extra,
  });
}

// Sends still in flight. The Worker waits for them (flushSentry) before a request or cron run ends.
const inFlight = new Set();
function track(p) { inFlight.add(p); p.finally(() => inFlight.delete(p)); return p; }
export function flushSentry() { return Promise.allSettled([...inFlight]); }

// Same handled problem at most once per 10 minutes per isolate, so a repeating cron failure can't use up the trial quota.
const SEEN_MS = 10 * 60 * 1000;
const seen = new Map();
function firstSighting(key) {
  const now = Date.now();
  for (const [k, t] of seen) if (now - t > SEEN_MS) seen.delete(k);
  if (seen.has(key)) return false;
  if (seen.size < 200) seen.set(key, now);
  return true;
}

function send(event) {
  const d = parseDsn(dsn);
  if (!d) return Promise.resolve();
  const body = [
    JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString(), dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n') + '\n';
  return fetch(`https://${d.host}/api/${d.projectId}/envelope/`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-sentry-envelope',
      'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${d.key}, sentry_client=ks-school-app/1.0`,
    },
    body,
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}

// Reports one thrown error. Pass ctx so the send finishes after the response is returned.
export function captureError(err, tags = {}, ctx) {
  if (!dsn) return Promise.resolve();
  const e = err && typeof err === 'object' ? err : { message: String(err) };
  const p = track(send(build('error', {
    exception: { values: [{ type: String(e.name || 'Error').slice(0, 80), value: String(e.message || ''), stacktrace: { frames: frames(e) } }] },
  }, tags)));
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  return p;
}

// Reports a handled problem that is not a thrown error, such as a failed sync.
export function captureMessage(message, level = 'warning', tags = {}, ctx) {
  if (!dsn) return Promise.resolve();
  const text = String(message);
  if (!firstSighting(level + '|' + text.slice(0, 120))) return Promise.resolve();
  const p = track(send(build(level, { message: text }, tags)));
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
  return p;
}
