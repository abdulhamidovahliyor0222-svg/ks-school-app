// Branded Telegram sticker set, built from our logo and MIT-licensed Fluent Emoji 3D
// (see THIRD_PARTY_LICENSES.md). createNewStickerSet is owned by OWNER_UID.
// Fallback: send our self-hosted WebP directly (still free-to-reuse art) — never a random pack.

export const STICKER_SET_NAME = 'korean_universities_by_korean_universities_bot';
export const STICKER_SET_TITLE = 'Korean Universities';
export const STICKER_SET_URL = 'https://t.me/addstickers/' + STICKER_SET_NAME;

export const STICKER_ITEMS = [
  { file: 'brand.webp', emoji: '🎓', role: 'brand' },
  { file: 'waving_hand.webp', emoji: '👋', role: 'start' },
  { file: 'graduation_cap.webp', emoji: '🎓', role: 'school' },
  { file: 'school.webp', emoji: '🏫', role: 'campus' },
  { file: 'books.webp', emoji: '📚', role: 'books' },
  { file: 'calendar.webp', emoji: '📅', role: 'timetable' },
  { file: 'chart_increasing.webp', emoji: '📊', role: 'grades' },
  { file: 'memo.webp', emoji: '📝', role: 'assignments' },
  { file: 'bell.webp', emoji: '🔔', role: 'alerts' },
  { file: 'sparkles.webp', emoji: '✨', role: 'sparkle' },
  { file: 'party_popper.webp', emoji: '🎉', role: 'invite' },
  { file: 'locked.webp', emoji: '🔒', role: 'privacy' },
  { file: 'globe_asia.webp', emoji: '🌏', role: 'globe' },
  { file: 'check_mark.webp', emoji: '✅', role: 'login' },
];

const CACHE_KEY = 'bot:stickers:v1';

function packInfo(set) {
  const ids = {};
  for (const s of set.stickers || []) {
    const item = STICKER_ITEMS.find(it => (s.emoji || '').includes(it.emoji) && !ids[it.role]);
    const fileId = s && s.file_id;
    if (item && fileId) ids[item.role] = fileId;
  }
  // If emoji collision (🎓 twice), assign leftover file_ids in order
  const used = new Set(Object.values(ids));
  const leftovers = (set.stickers || []).map(s => s.file_id).filter(id => id && !used.has(id));
  for (const it of STICKER_ITEMS) {
    if (!ids[it.role] && leftovers.length) ids[it.role] = leftovers.shift();
  }
  return { name: set.name || STICKER_SET_NAME, title: set.title || STICKER_SET_TITLE, ids, count: (set.stickers || []).length };
}

async function fetchAsset(env, origin, path) {
  const pth = path.startsWith('/') ? path : '/' + path;
  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    try {
      const r = await env.ASSETS.fetch(new Request('https://assets' + pth));
      if (r && r.ok) return r;
    } catch {}
  }
  try { return await fetch(String(origin || '').replace(/\/$/, '') + pth); }
  catch { return null; }
}
async function fetchWebp(env, origin, file) {
  const r = await fetchAsset(env, origin, '/stickers/' + file);
  if (!r || !r.ok) return null;
  const buf = await r.arrayBuffer();
  return buf && buf.byteLength > 100 ? buf : null;
}

export async function ensureStickerSet(env, origin, tg, tgForm) {
  if (!env.OWNER_UID) return { ok: false, description: 'OWNER_UID not set — sticker set not created' };
  if (env.KV) {
    const cached = await env.KV.get(CACHE_KEY, 'json');
    if (cached && cached.name === STICKER_SET_NAME && cached.ids && cached.ids.start) return { ok: true, cached: true, ...cached };
  }
  const existing = await tg(env, 'getStickerSet', { name: STICKER_SET_NAME });
  if (existing && existing.ok && existing.result) {
    const info = packInfo(existing.result);
    if (env.KV) await env.KV.put(CACHE_KEY, JSON.stringify(info));
    return { ok: true, ...info };
  }
  const uploaded = [];
  for (const item of STICKER_ITEMS) {
    const buf = await fetchWebp(env, origin, item.file);
    if (!buf) continue;
    const form = new FormData();
    form.append('user_id', String(env.OWNER_UID));
    form.append('sticker_format', 'static');
    form.append('sticker', new Blob([buf], { type: 'image/webp' }), item.file);
    const up = await tgForm(env, 'uploadStickerFile', form);
    const fileId = up && up.ok && up.result && up.result.file_id;
    if (fileId) uploaded.push({ ...item, fileId });
  }
  if (!uploaded.length) return { ok: false, description: 'could not upload sticker files' };
  const body = {
    user_id: Number(env.OWNER_UID),
    name: STICKER_SET_NAME,
    title: STICKER_SET_TITLE,
    sticker_type: 'regular',
    stickers: uploaded.map(s => ({ sticker: s.fileId, format: 'static', emoji_list: [s.emoji] })),
  };
  let created = await tg(env, 'createNewStickerSet', body);
  if (created && created.ok) {
    const got = await tg(env, 'getStickerSet', { name: STICKER_SET_NAME });
    const info = packInfo((got && got.result) || { name: STICKER_SET_NAME, stickers: uploaded.map(s => ({ file_id: s.fileId, emoji: s.emoji })) });
    // Prefer our known role map from upload order
    for (const s of uploaded) if (s.fileId) info.ids[s.role] = s.fileId;
    if (env.KV) await env.KV.put(CACHE_KEY, JSON.stringify(info));
    return { ok: true, created: true, ...info };
  }
  // Already exists under a race, or a recoverable error — try get + add missing
  const again = await tg(env, 'getStickerSet', { name: STICKER_SET_NAME });
  if (again && again.ok) {
    const info = packInfo(again.result);
    for (const s of uploaded) if (s.fileId) info.ids[s.role] = info.ids[s.role] || s.fileId;
    if (env.KV) await env.KV.put(CACHE_KEY, JSON.stringify(info));
    return { ok: true, existed: true, description: created && created.description, ...info };
  }
  return { ok: false, description: (created && created.description) || 'createNewStickerSet failed' };
}

export async function stickerId(env, role) {
  if (!env.KV) return '';
  const cached = await env.KV.get(CACHE_KEY, 'json');
  return (cached && cached.ids && (cached.ids[role] || cached.ids.start)) || '';
}

// At most one sticker per flow. Prefer a file_id from our set; otherwise attach our WebP by URL.
export async function sendFlowSticker(env, chatId, role, origin, tg, token) {
  if (!chatId) return { ok: false, skipped: true };
  const fileId = await stickerId(env, role);
  if (fileId) {
    const r = await tg(env, 'sendSticker', { chat_id: Number(chatId), sticker: fileId }, token);
    if (r && r.ok) return r;
  }
  // /start still sends our self-hosted WebP by URL if the set isn't ready yet.
  // Login success is quieter: only send once the branded set exists (one sticker per flow).
  if (role !== 'start') return { ok: false, skipped: true };
  const item = STICKER_ITEMS.find(s => s.role === role) || STICKER_ITEMS.find(s => s.role === 'start');
  const url = String(origin || '').replace(/\/$/, '') + '/stickers/' + item.file;
  return tg(env, 'sendSticker', { chat_id: Number(chatId), sticker: url }, token);
}
