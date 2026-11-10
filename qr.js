// QR helpers for invite links. Encoding is vendored from uqr (MIT,
// Nayuki / Anthony Fu) in ./vendor/uqr.mjs so the codes actually scan.
import { encode } from './vendor/uqr.mjs';

export function qrMatrix(text) {
  const r = encode(String(text || ''), { ecc: 'L', border: 0, maxVersion: 10 });
  return { matrix: r.data.map(row => row.map(v => (v ? 1 : 0))), size: r.size, ver: r.version, mask: r.maskPattern };
}

export function qrSvg(text, { sizePx = 220, color = '#0B0820', bg = '#ffffff', pad = 4 } = {}) {
  const { matrix, size } = qrMatrix(text);
  const dim = size + pad * 2;
  let rects = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (matrix[y][x]) {
    rects += `<rect x="${x + pad}" y="${y + pad}" width="1" height="1"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" aria-hidden="false" role="img"><rect width="100%" height="100%" fill="${bg}"/><g fill="${color}">${rects}</g></svg>`;
}
