// Sentry error monitoring for the Worker. Privacy first: this app handles student portal passwords,
// e-class one-time codes and Telegram ids, so nothing request-shaped may leave the Worker.
// No SENTRY_DSN secret = the SDK stays off (tests, local dev, and any deploy before the secret is set).

const REDACTIONS = [
  [/userPass=[^&\s"']*/gi, 'userPass=[redacted]'],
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

// beforeSend: runs on every error event. Remove request data entirely, then redact text that remains.
export function scrubEvent(event) {
  if (!event) return event;
  if (event.request) {
    // keep only the method and the path; never the body, headers, cookies, or query string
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

// Traces carry URLs and cron names only; strip anything else that could identify a student.
export function scrubTransaction(event) {
  if (!event) return event;
  if (event.request) {
    let path = '';
    try { path = new URL(event.request.url).pathname; } catch {}
    event.request = { method: event.request.method, url: path || undefined };
  }
  delete event.user;
  delete event.extra;
  return event;
}

export function sentryOptions(env) {
  return {
    dsn: env && env.SENTRY_DSN ? env.SENTRY_DSN : undefined,
    environment: 'production',
    sendDefaultPii: false,
    tracesSampleRate: 0.05,        // 8 users + a */5 cron: keep traces cheap
    traceLifecycle: 'static',      // so beforeSendTransaction (our scrubber) really runs
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubTransaction,
    beforeBreadcrumb: () => null,  // no fetch/console breadcrumbs: they hold portal URLs and form fields
  };
}
