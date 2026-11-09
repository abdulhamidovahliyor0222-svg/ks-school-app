// Credential vault: AES-256-GCM. Key material comes from CRED_KEY (current) and, during a rotation, CRED_KEY_OLD.
// Every sealed value carries a non-secret key id (a short hash of the key material) so an old row can still be opened
// with the previous key. The Telegram user id is bound in as additional authenticated data, so a ciphertext copied
// into another user's row fails to decrypt. Plaintext passwords are never logged, returned, or stored outside the envelope.
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const keys = new Map(), kids = new Map();
async function key(raw, label) {
  if (!raw) throw new Error(label + ' not configured');
  if (keys.has(raw)) return keys.get(raw);
  const bytes = unb64(raw); if (bytes.length !== 32) throw new Error(label + ' must be 32 bytes (base64)');
  const k = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']); keys.set(raw, k); return k;
}
// Key id: first 8 hex chars of SHA-256(key material). Not reversible and safe to store next to the ciphertext.
export async function keyId(raw) {
  if (!raw) return '';
  if (kids.has(raw)) return kids.get(raw);
  let id = '';
  try { id = hex(await crypto.subtle.digest('SHA-256', unb64(raw))).slice(0, 8); } catch { id = ''; }
  kids.set(raw, id); return id;
}
export async function seal(env, uid, obj) {
  const raw = env.CRED_KEY; if (!raw) throw new Error('CRED_KEY not configured');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('ks-cred-v2:' + uid) }, await key(raw, 'CRED_KEY'), te.encode(JSON.stringify(obj)));
  return { v: 2, kid: await keyId(raw), iv: b64(iv), ct: b64(ct) };
}
// Opens a stored envelope. Never throws: returns { ok, value, kid, rotated } or { ok:false, reason } with a
// non-secret reason (the caller logs it once and marks the account as needing the password again).
export async function openBox(env, uid, box) {
  if (!box || typeof box !== 'object') return { ok: false, reason: 'no envelope' };
  const v = box.v === 2 ? 2 : box.v === 1 ? 1 : 0;
  if (!v || !box.iv || !box.ct) return { ok: false, reason: 'unreadable envelope' };
  const candidates = [];
  if (env.CRED_KEY) candidates.push({ raw: env.CRED_KEY, kid: await keyId(env.CRED_KEY), current: true });
  if (env.CRED_KEY_OLD) candidates.push({ raw: env.CRED_KEY_OLD, kid: await keyId(env.CRED_KEY_OLD), current: false });
  if (!candidates.length) return { ok: false, reason: 'CRED_KEY not configured' };
  const use = box.kid ? candidates.filter(c => c.kid === box.kid) : candidates;
  if (!use.length) return { ok: false, reason: 'key ' + String(box.kid).slice(0, 8) + ' is no longer configured' };
  const aad = (v === 2 ? 'ks-cred-v2:' : 'ks-cred-v1:') + uid;
  for (const c of use) {
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: te.encode(aad) }, await key(c.raw, c.current ? 'CRED_KEY' : 'CRED_KEY_OLD'), unb64(box.ct));
      return { ok: true, value: JSON.parse(td.decode(pt)), kid: c.kid, rotated: !c.current };
    } catch { }
  }
  return { ok: false, reason: 'decrypt failed' };
}
// Back-compat helper: value or null. Callers that must react to a broken row use openBox instead.
export async function open(env, uid, box) { const r = await openBox(env, uid, box); return r.ok ? r.value : null; }
