// Compact QR encoder (byte mode, ECC L). Returns an SVG string. No network.
// Enough for a t.me referral URL (~60–80 characters).

const GF_EXP = new Uint8Array(512), GF_LOG = new Uint8Array(256);
(function initGF() {
  for (let x = 1, i = 0; i < 255; i++) { GF_EXP[i] = x; GF_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();
const gmul = (a, b) => (a && b) ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;

function rsGenerator(ec) {
  let poly = [1];
  for (let i = 0; i < ec; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gmul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}
function rsEncode(data, ec) {
  const gen = rsGenerator(ec);
  const out = new Array(ec).fill(0);
  for (const b of data) {
    const f = b ^ out[0];
    out.shift(); out.push(0);
    if (!f) continue;
    for (let i = 0; i < gen.length - 1; i++) out[i] ^= gmul(gen[i + 1], f);
  }
  return out;
}

// [version]: [total data bytes, ec bytes per block, blocks group1, data bytes/block g1, blocks g2, data bytes/block g2]
// ECC level L only.
const VERS = {
  1:  [19, 7, 1, 19, 0, 0],
  2:  [34, 10, 1, 34, 0, 0],
  3:  [55, 15, 1, 55, 0, 0],
  4:  [80, 20, 1, 80, 0, 0],
  5:  [108, 26, 1, 108, 0, 0],
  6:  [136, 18, 2, 68, 0, 0],
  7:  [156, 20, 2, 78, 0, 0],
  8:  [194, 24, 2, 97, 0, 0],
  9:  [232, 30, 2, 116, 0, 0],
  10: [274, 18, 2, 68, 2, 69],
};
const ALIGN = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

function versionFor(len) {
  for (const v of Object.keys(VERS).map(Number).sort((a, b) => a - b)) {
    const cap = VERS[v][0] - (v >= 10 ? 4 : 3); // mode 4 + length 8 or 16, roughly
    const need = 2 + (v >= 10 ? 2 : 1) + len + 1; // mode, len, data, terminator/pad later compared to data capacity
    if (len + (v >= 10 ? 4 : 3) <= VERS[v][0]) return v;
  }
  throw new Error('QR too long');
}

function bitsPush(bits, val, n) { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); }
function bitsToBytes(bits) {
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | (bits[i + j] || 0);
    out.push(b);
  }
  return out;
}

function encodeData(text, ver) {
  const bytes = [...new TextEncoder().encode(text)];
  const [dataCap] = VERS[ver];
  const bits = [];
  bitsPush(bits, 0b0100, 4);
  bitsPush(bits, bytes.length, ver >= 10 ? 16 : 8);
  for (const b of bytes) bitsPush(bits, b, 8);
  const maxBits = dataCap * 8;
  const remain = maxBits - bits.length;
  bitsPush(bits, 0, Math.min(4, remain));
  while (bits.length % 8) bits.push(0);
  const data = bitsToBytes(bits);
  const pads = [0xec, 0x11];
  let p = 0;
  while (data.length < dataCap) data.push(pads[p++ % 2]);
  return data.slice(0, dataCap);
}

function interleave(data, ver) {
  const [, ec, g1, d1, g2, d2] = VERS[ver];
  const blocks = [];
  let off = 0;
  for (let i = 0; i < g1; i++) { const d = data.slice(off, off + d1); off += d1; blocks.push({ d, e: rsEncode(d, ec) }); }
  for (let i = 0; i < g2; i++) { const d = data.slice(off, off + d2); off += d2; blocks.push({ d, e: rsEncode(d, ec) }); }
  const out = [];
  const maxD = Math.max(d1, d2 || 0);
  for (let i = 0; i < maxD; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ec; i++) for (const b of blocks) out.push(b.e[i]);
  return out;
}

function reserved(size) {
  const r = Array.from({ length: size }, () => Array(size).fill(0));
  const mark = (x, y) => { if (x >= 0 && y >= 0 && x < size && y < size) r[y][x] = 1; };
  const finder = (x, y) => { for (let i = -1; i <= 7; i++) for (let j = -1; j <= 7; j++) mark(x + i, y + j); };
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7);
  for (let i = 0; i < size; i++) { mark(i, 6); mark(6, i); }
  return r;
}

function placeFinders(mod, size) {
  const draw = (x, y) => {
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      const on = i === 0 || i === 6 || j === 0 || j === 6 || (i >= 2 && i <= 4 && j >= 2 && j <= 4);
      mod[y + j][x + i] = on ? 1 : 0;
    }
  };
  draw(0, 0); draw(size - 7, 0); draw(0, size - 7);
}

function placeAlign(mod, res, ver) {
  const pos = ALIGN[ver];
  for (const y of pos) for (const x of pos) {
    if ((x < 9 && y < 9) || (x > ver * 4 && y < 9) || (x < 9 && y > ver * 4)) continue; // skip finder corners
    // more accurate skip: if overlaps finder
    if ((x <= 8 && y <= 8) || (x >= mod.length - 9 && y <= 8) || (x <= 8 && y >= mod.length - 9)) continue;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const xx = x + i, yy = y + j;
      const on = Math.max(Math.abs(i), Math.abs(j)) !== 1; // 5x5 with hollow ring... actually align is 5x5: outer on, inner off, center on
      const d = Math.max(Math.abs(i), Math.abs(j));
      mod[yy][xx] = (d === 0 || d === 2) ? 1 : 0;
      res[yy][xx] = 1;
    }
  }
}

function placeTiming(mod, size) {
  for (let i = 0; i < size; i++) { mod[6][i] = i % 2 === 0 ? 1 : 0; mod[i][6] = i % 2 === 0 ? 1 : 0; }
}

// Version info is needed for version >= 7; we support up to 10 so must include it.
const VERSION_BITS = {
  7: 0x07C94, 8: 0x085BC, 9: 0x09A99, 10: 0x0A4D3,
};
function placeVersion(mod, res, ver, size) {
  if (ver < 7) return;
  let bits = VERSION_BITS[ver];
  for (let i = 0; i < 18; i++) {
    const bit = (bits >> i) & 1;
    const a = i % 3, b = Math.floor(i / 3);
    mod[size - 11 + a][b] = bit; res[size - 11 + a][b] = 1;
    mod[b][size - 11 + a] = bit; res[b][size - 11 + a] = 1;
  }
}

function formatBits(mask) {
  // ECC L = 01, mask 3 bits; BCH(15,5) with 0x537 and xor 0x5412
  let data = (0b01 << 3) | mask;
  let d = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i--) if (d >> i) d ^= gen << (i - 10);
  return (data << 10 | d) ^ 0x5412;
}

function placeFormat(mod, res, mask, size) {
  const bits = formatBits(mask);
  const set = (x, y, b) => { mod[y][x] = b; };
  for (let i = 0; i < 15; i++) {
    const b = (bits >> i) & 1;
    // horizontal near top-left + bottom-left
    if (i < 6) set(i, 8, b);
    else if (i === 6) set(7, 8, b);
    else set(size - 15 + i, 8, b);
    // vertical near top-left + top-right
    if (i < 8) set(8, size - 1 - i, b);
    else if (i === 8) set(8, 7, b); // after timing
    // remaining go up the left
  }
  // standard placement:
  // dest 1: (0,8)..(5,8), (7,8), (8,8), (8,7), (8,5)..(8,0)
  // dest 2: (size-1,8)..(size-8,8) and (8,size-1)..(8,size-7) with dark module
  // Let me do the canonical map:
}

function placeFormatCanon(mod, mask, size) {
  const bits = formatBits(mask);
  const positionsH = [];
  // horizontal: x = 0..5, 7, 8 then size-8 .. size-1
  const xs = [0, 1, 2, 3, 4, 5, 7, 8, size - 8, size - 7, size - 6, size - 5, size - 4, size - 3, size - 2, size - 1];
  // that's 16, we need 15. The two copies are 15 each, overlapping timing.
  // Copy A (around TL):
  const a = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const b = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  // bit order: bit 0 (LSB) goes to [0,8] and [8, size-1]
  // Official: i=0 is LSB at (0,8) / (8, size-1)
  const orderA = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
  const orderB = [[8, size - 1], [8, size - 2], [8, size - 3], [8, size - 4], [8, size - 5], [8, size - 6], [8, size - 7], [size - 8, 8], [size - 7, 8], [size - 6, 8], [size - 5, 8], [size - 4, 8], [size - 3, 8], [size - 2, 8], [size - 1, 8]];
  for (let i = 0; i < 15; i++) {
    const bit = (bits >> i) & 1;
    const [x1, y1] = orderA[i]; mod[y1][x1] = bit;
    const [x2, y2] = orderB[i]; mod[y2][x2] = bit;
  }
  mod[size - 8][8] = 1; // dark module
}

function maskFn(m, x, y) {
  switch (m) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function placeData(mod, res, bytes, size) {
  const bits = [];
  for (const b of bytes) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  let k = 0;
  let dir = -1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const y = dir < 0 ? size - 1 - i : i;
      for (const dx of [0, 1]) {
        const x = col - dx;
        if (res[y][x]) continue;
        mod[y][x] = bits[k++] || 0;
      }
    }
    dir = -dir;
  }
}

function applyMask(mod, res, mask, size) {
  const out = mod.map(row => row.slice());
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!res[y][x] && maskFn(mask, x, y)) out[y][x] ^= 1;
  }
  return out;
}

function penalty(mod, size) {
  let score = 0;
  // N1: 5+ same in a row/col
  const run = (get) => {
    for (let i = 0; i < size; i++) {
      let last = get(i, 0), n = 1;
      for (let j = 1; j < size; j++) {
        const v = get(i, j);
        if (v === last) n++;
        else { if (n >= 5) score += n - 2; last = v; n = 1; }
      }
      if (n >= 5) score += n - 2;
    }
  };
  run((r, c) => mod[r][c]);
  run((c, r) => mod[r][c]);
  // N2: 2x2 blocks
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
    const v = mod[y][x];
    if (v === mod[y][x + 1] && v === mod[y + 1][x] && v === mod[y + 1][x + 1]) score += 3;
  }
  // N3: finder-like
  const pat = (arr) => {
    const s = arr.join('');
    const a = '10111010000', b = '00001011101';
    let i = 0;
    while ((i = s.indexOf(a, i)) >= 0) { score += 40; i++; }
    i = 0;
    while ((i = s.indexOf(b, i)) >= 0) { score += 40; i++; }
  };
  for (let i = 0; i < size; i++) { pat(mod[i]); pat(mod.map(r => r[i])); }
  // N4: proportion
  let dark = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) dark += mod[y][x];
  const pct = dark * 100 / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

function build(text) {
  const bytes = new TextEncoder().encode(text);
  const ver = versionFor(bytes.length);
  const size = 21 + (ver - 1) * 4;
  const data = interleave(encodeData(text, ver), ver);
  const res = reserved(size);
  placeAlign(res, res, ver); // mark alignment reserved first on a copy? we'll mark on res only then draw
  // rebuild res properly
  const reservedMap = Array.from({ length: size }, () => Array(size).fill(0));
  const markFinderZone = (x, y) => { for (let i = -1; i <= 7; i++) for (let j = -1; j <= 7; j++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < size && yy < size) reservedMap[yy][xx] = 1; } };
  markFinderZone(0, 0); markFinderZone(size - 7, 0); markFinderZone(0, size - 7);
  for (let i = 0; i < size; i++) { reservedMap[6][i] = 1; reservedMap[i][6] = 1; }
  // format areas
  for (let i = 0; i < 9; i++) { reservedMap[8][i] = 1; reservedMap[i][8] = 1; }
  for (let i = 0; i < 8; i++) { reservedMap[8][size - 1 - i] = 1; reservedMap[size - 1 - i][8] = 1; }
  reservedMap[size - 8][8] = 1;
  const pos = ALIGN[ver];
  for (const y of pos) for (const x of pos) {
    if ((x <= 8 && y <= 8) || (x >= size - 9 && y <= 8) || (x <= 8 && y >= size - 9)) continue;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) reservedMap[y + j][x + i] = 1;
  }
  if (ver >= 7) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      reservedMap[i][size - 11 + j] = 1;
      reservedMap[size - 11 + j][i] = 1;
    }
  }

  function drawPatterns(mod) {
    placeFinders(mod, size);
    placeTiming(mod, size);
    // alignment
    for (const y of pos) for (const x of pos) {
      if ((x <= 8 && y <= 8) || (x >= size - 9 && y <= 8) || (x <= 8 && y >= size - 9)) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const d = Math.max(Math.abs(i), Math.abs(j));
        mod[y + j][x + i] = (d === 0 || d === 2) ? 1 : 0;
      }
    }
    placeVersion(mod, reservedMap, ver, size);
  }

  const base = Array.from({ length: size }, () => Array(size).fill(0));
  drawPatterns(base);
  placeData(base, reservedMap, data, size);

  let best = null, bestScore = Infinity, bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const masked = applyMask(base, reservedMap, mask, size);
    drawPatterns(masked);
    placeFormatCanon(masked, mask, size);
    const sc = penalty(masked, size);
    if (sc < bestScore) { bestScore = sc; best = masked; bestMask = mask; }
  }
  return { matrix: best, size, ver, mask: bestMask };
}

export function qrMatrix(text) { return build(String(text || '')); }

export function qrSvg(text, { sizePx = 220, color = '#0B0820', bg = '#ffffff', pad = 4 } = {}) {
  const { matrix, size } = build(String(text || ''));
  const dim = size + pad * 2;
  let rects = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (matrix[y][x]) {
    rects += `<rect x="${x + pad}" y="${y + pad}" width="1" height="1"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" aria-hidden="false" role="img"><rect width="100%" height="100%" fill="${bg}"/>` +
    `<g fill="${color}">${rects}</g></svg>`;
}
