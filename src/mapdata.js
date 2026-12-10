// Map data (ADR 0050): a map is plain data, so the shipped maps, the editor and players' own maps share one format.
//   heights: the terrain grid's vertex heights (N1 × N1, row by row from −x −z), 16-bit centimetres, base64
//   water:   null, or { level, wet }: wet marks the grid vertices where the surface is drawn (a bitset, base64); it
//            only shows where the ground is below the level, so painting a generous area gives a soft shoreline
//   cliff:   impassable ground (the 2 m nav cells, NN × NN, a bitset, base64): ridges, rock faces
//   bridges: [{ x0, z0, x1, z1, w }]: decks from bank to bank, w the half-width
//   bases, points, ore, bags ([x, z, facing]), trees and rocks ([x, z, scale, turn]) as lists
//   vs2:     optional { bases, ore }: the two enemy bases and extra ore for 1v2 (otherwise the defaults below)
export const MAP_FORMAT = 1;
export const VS2_DEFAULT = { bases: [{ x: -110, z: 165 }, { x: 110, z: 165 }], ore: [{ x: 58, z: 148 }] };

export function b64enc(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64dec(s) {
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
export function packHeights(f) {
  const a = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) a[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 100)));
  return b64enc(new Uint8Array(a.buffer));
}
export function unpackHeights(s, n) {
  const u = b64dec(s), a = new Int16Array(u.buffer, 0, u.length >> 1), f = new Float32Array(n);
  for (let i = 0; i < n; i++) f[i] = (a[i] || 0) / 100;
  return f;
}
export function packBits(arr) {
  const u = new Uint8Array((arr.length + 7) >> 3);
  for (let i = 0; i < arr.length; i++) if (arr[i]) u[i >> 3] |= 1 << (i & 7);
  return b64enc(u);
}
export function unpackBits(s, n) {
  const u = s ? b64dec(s) : new Uint8Array(0), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (u[i >> 3] >> (i & 7)) & 1;
  return out;
}
// a map read from a file or the browser: the fields a game needs, with sane defaults, or an error saying what's wrong
export function checkMap(m) {
  if (!m || typeof m !== 'object') return 'Not a map';
  if (m.format !== MAP_FORMAT) return `Map format ${m.format} isn't supported (this game reads format ${MAP_FORMAT})`;
  if (m.size !== 440 || m.seg !== 110) return 'Maps are 440 m with a 110-cell grid';
  if (typeof m.heights !== 'string') return 'The map has no terrain';
  if (!Array.isArray(m.bases) || m.bases.length !== 2) return 'A map needs two bases';
  if (!Array.isArray(m.points) || m.points.length !== 3) return 'A map needs three capture points (A, B and C)';
  if (!Array.isArray(m.ore) || m.ore.length < 2) return 'A map needs at least two ore fields';
  const inside = q => q && Number.isFinite(q.x) && Number.isFinite(q.z) && Math.abs(q.x) <= 196 && Math.abs(q.z) <= 196;
  if (![...m.bases, ...m.points, ...m.ore].every(inside)) return 'Bases, capture points and ore must be on the map, 24 m in from the edge';
  for (const k of ['trees', 'rocks', 'bags']) if (m[k] !== undefined && !(Array.isArray(m[k]) && m[k].every(t => Array.isArray(t) && t.every(Number.isFinite)))) return `The map's ${k} list is malformed`;
  if (m.bridges !== undefined && !(Array.isArray(m.bridges) && m.bridges.every(b => ['x0', 'z0', 'x1', 'z1', 'w'].every(k => Number.isFinite(b[k]))))) return "The map's bridges are malformed";
  return null;
}

/* ---------- map links (ADR 0052): a whole map in a URL's #fragment ----------
   The heights are stored as the error of predicting each from its neighbours (left + up − up-left), which is near zero
   on smooth ground, as zigzag varints; the rest of the map is JSON. Both are deflated together and written in base64url.
   Lossless: a map opened from a link is the map that was shared, to the centimetre. About 12–14 KB for the shipped maps */
const LINK_TAG = 'S1';
const b64url = u8 => b64enc(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => b64dec(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }
export async function encodeLink(m) {
  const n = m.seg + 1, H = new Int16Array(b64dec(m.heights).buffer), bytes = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, a = i ? H[k - 1] : 0, b = j ? H[k - n] : 0, c = i && j ? H[k - n - 1] : 0;
    let d = H[k] - (i && j ? a + b - c : i ? a : b), u = d < 0 ? -2 * d - 1 : 2 * d;
    while (u >= 128) { bytes.push(128 | (u & 127)); u >>>= 7; } bytes.push(u);
  }
  const rest = { ...m, heights: '' }; delete rest.draft; delete rest.key;
  const json = new TextEncoder().encode(JSON.stringify(rest)), head = new Uint8Array(4);
  new DataView(head.buffer).setUint32(0, json.length, true);
  const all = new Uint8Array(4 + json.length + bytes.length); all.set(head); all.set(json, 4); all.set(bytes, 4 + json.length);
  return LINK_TAG + b64url(await pipe(all, new CompressionStream('deflate-raw')));
}
export async function decodeLink(code) {
  if (!code || !code.startsWith(LINK_TAG)) throw new Error('This isn\'t a Spearpoint map link');
  let all; try { all = await pipe(unb64url(code.slice(LINK_TAG.length)), new DecompressionStream('deflate-raw')); } catch (e) { throw new Error('The map link is damaged or cut short'); }
  const len = new DataView(all.buffer).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + len)));
  const n = m.seg + 1, H = new Int16Array(n * n); let p = 4 + len;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let u = 0, sh = 0, b; do { if (p >= all.length) throw new Error('The map link is cut short'); b = all[p++]; u |= (b & 127) << sh; sh += 7; } while (b & 128);
    const k = j * n + i, a = i ? H[k - 1] : 0, bb = j ? H[k - n] : 0, c = i && j ? H[k - n - 1] : 0, d = u & 1 ? -(u + 1) / 2 : u / 2;
    H[k] = d + (i && j ? a + bb - c : i ? a : bb);
  }
  m.heights = b64enc(new Uint8Array(H.buffer));
  const err = checkMap(m); if (err) throw new Error(err);
  return m;
}
// a short id for a map that came from a link, so opening the same link twice keeps one copy
export function linkId(code) { let h = 2166136261; for (let i = 0; i < code.length; i++) { h ^= code.charCodeAt(i); h = Math.imul(h, 16777619); } return 'l' + (h >>> 0).toString(36); }
