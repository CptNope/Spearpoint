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
// map sizes (ADR 0055): the grid stays 4 m, so a size is its number of cells
export const SIZES = { small: { size: 320, seg: 80, name: 'Small (320 m)' }, standard: { size: 440, seg: 110, name: 'Standard (440 m)' }, large: { size: 560, seg: 140, name: 'Large (560 m)' } };
// the 1v2 enemy bases for a map without its own: the standard spots, scaled to the map's size
export const vs2Default = size => { const f = (size || 440) / 440, sc = q => ({ x: Math.round(q.x * f), z: Math.round(q.z * f) }); return { bases: VS2_DEFAULT.bases.map(sc), ore: VS2_DEFAULT.ore.map(sc) }; };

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
// whether a map can be played, as the reason it can't (or null). Maps come from other players as files and links, so
// everything is checked: shapes, sizes, ranges and counts, and every name is plain text (the pages always show it as
// text, too)
const LIMITS = { trees: 4000, rocks: 2000, bags: 200, bridges: 40, ore: 30 };
export function checkMap(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'Not a map';
  if (m.format !== MAP_FORMAT) return `Map format ${m.format} isn't supported (this game reads format ${MAP_FORMAT})`;
  if (!Object.values(SIZES).some(z => z.size === m.size && z.seg === m.seg)) return 'Maps are 320, 440 or 560 m across, on a 4 m grid';
  if (typeof m.name !== 'string' || !m.name.trim() || m.name.length > 40) return 'A map needs a name of up to 40 characters';
  if (m.blurb !== undefined && (typeof m.blurb !== 'string' || m.blurb.length > 200)) return 'The map\'s description is too long (200 characters at most)';
  const N1 = m.seg + 1, half = m.size / 2, edge = half - 24;
  // terrain: exactly one height per grid point, in range
  if (typeof m.heights !== 'string') return 'The map has no terrain';
  let H; try { H = b64dec(m.heights); } catch (e) { return 'The map\'s terrain is damaged'; }
  if (H.length !== N1 * N1 * 2) return 'The map\'s terrain is the wrong size';
  const I = new Int16Array(H.buffer, H.byteOffset, N1 * N1); for (let k = 0; k < I.length; k++) if (I[k] < -5000 || I[k] > 8000) return 'The map\'s terrain goes out of range (−50 m to 80 m)';
  if (m.water !== null && m.water !== undefined) {
    const W = m.water, lvl = v => Number.isFinite(v) && v >= -20 && v <= 40;
    if (typeof W !== 'object') return 'The map\'s water is malformed';
    if (Array.isArray(W.levels)) {   // several levels: a byte per vertex, 0 dry or 1..8
      if (!W.levels.length || W.levels.length > 8 || !W.levels.every(lvl) || typeof W.at !== 'string') return 'The map\'s water is malformed (up to 8 levels, −20 m to 40 m)';
      let A; try { A = b64dec(W.at); } catch (e) { return 'The map\'s water is damaged'; }
      if (A.length !== N1 * N1 || A.some(v => v > W.levels.length)) return 'The map\'s water is the wrong size';
    } else {
      if (!lvl(W.level) || typeof W.wet !== 'string') return 'The map\'s water is malformed';
      try { if (b64dec(W.wet).length > Math.ceil(N1 * N1 / 8)) return 'The map\'s water is the wrong size'; } catch (e) { return 'The map\'s water is damaged'; }
    }
  }
  if (m.paint !== undefined) {
    let P; try { P = typeof m.paint === 'string' ? b64dec(m.paint) : null; } catch (e) { P = null; }
    if (!P || P.length !== N1 * N1 || P.some(v => v > 4)) return 'The map\'s paint is damaged';
  }
  if (m.cliff !== undefined && typeof m.cliff !== 'string') return 'The map\'s cliffs are malformed';
  if (m.cliff) try { if (b64dec(m.cliff).length > Math.ceil((m.size / 2) ** 2 / 8)) return 'The map\'s cliffs are the wrong size'; } catch (e) { return 'The map\'s cliffs are damaged'; }
  // bases, points and ore
  if (!Array.isArray(m.bases) || m.bases.length !== 2) return 'A map needs two bases';
  if (!Array.isArray(m.points) || m.points.length !== 3) return 'A map needs three capture points (A, B and C)';
  if (m.points.map(p => p && p.n).sort().join('') !== 'ABC') return 'The capture points must be named A, B and C';
  if (!Array.isArray(m.ore) || m.ore.length < 2) return 'A map needs at least two ore fields';
  if (m.ore.length > LIMITS.ore) return `A map can have at most ${LIMITS.ore} ore fields`;
  const inside = q => q && Number.isFinite(q.x) && Number.isFinite(q.z) && Math.abs(q.x) <= edge && Math.abs(q.z) <= edge;
  if (![...m.bases, ...m.points, ...m.ore].every(inside)) return 'Bases, capture points and ore must be on the map, 24 m in from the edge';
  if (m.vs2 !== undefined && !(m.vs2 && Array.isArray(m.vs2.bases) && m.vs2.bases.length === 2 && Array.isArray(m.vs2.ore) && m.vs2.ore.length >= 1 && m.vs2.ore.length <= 4 && [...m.vs2.bases, ...m.vs2.ore].every(inside))) return 'The map\'s 1v2 bases are malformed';
  // cover, scenery and bridges
  const rows = (k, n, ok) => m[k] === undefined || (Array.isArray(m[k]) && m[k].length <= LIMITS[k] && m[k].every(t => Array.isArray(t) && t.length === n && t.every(Number.isFinite) && Math.abs(t[0]) <= half && Math.abs(t[1]) <= half && ok(t)));
  if (!rows('trees', 4, t => t[2] >= 0.3 && t[2] <= 4)) return `The map's trees are malformed (at most ${LIMITS.trees})`;
  if (!rows('rocks', 4, t => t[2] >= 0.3 && t[2] <= 5)) return `The map's rocks are malformed (at most ${LIMITS.rocks})`;
  if (!rows('bags', 3, () => true)) return `The map's sandbags are malformed (at most ${LIMITS.bags})`;
  if (m.bridges !== undefined && !(Array.isArray(m.bridges) && m.bridges.length <= LIMITS.bridges && m.bridges.every(b => b && ['x0', 'z0', 'x1', 'z1', 'w'].every(k => Number.isFinite(b[k]))
    && b.w >= 2 && b.w <= 10 && Math.hypot(b.x1 - b.x0, b.z1 - b.z0) >= 8 && Math.hypot(b.x1 - b.x0, b.z1 - b.z0) <= 200 && [b.x0, b.z0, b.x1, b.z1].every(v => Math.abs(v) <= half)))) return 'The map\'s bridges are malformed (2–10 m wide, 8–200 m long)';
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
  const rest = { ...m, heights: '' }; delete rest.draft; delete rest.key; delete rest.rev; delete rest.saved;   // this browser's bookkeeping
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
