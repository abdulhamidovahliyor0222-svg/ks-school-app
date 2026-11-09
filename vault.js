// Credential vault: AES-256-GCM, key from the CRED_KEY Worker secret (base64, 32 bytes). The user id is bound in as
// additional authenticated data, so a ciphertext copied into another user's row fails to decrypt.
// Plaintext passwords are never logged, returned, or stored outside this envelope.
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const keys = new Map();
async function key(env) {
  const raw = env.CRED_KEY; if (!raw) throw new Error('CRED_KEY not configured');
  if (keys.has(raw)) return keys.get(raw);
  const bytes = unb64(raw); if (bytes.length !== 32) throw new Error('CRED_KEY must be 32 bytes (base64)');
  const k = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']); keys.set(raw, k); return k;
}
export async function seal(env, uid, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('ks-cred-v1:' + uid) }, await key(env), te.encode(JSON.stringify(obj)));
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}
export async function open(env, uid, box) {
  if (!box || box.v !== 1) return null;
  try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: te.encode('ks-cred-v1:' + uid) }, await key(env), unb64(box.ct)); return JSON.parse(td.decode(pt)); }
  catch { return null; }
}
