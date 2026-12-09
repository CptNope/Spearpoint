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
