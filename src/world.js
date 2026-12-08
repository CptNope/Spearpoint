// Terrain, scenery, ore fields, capture points, ray queries and the navigation grid.
import { THREE, scene, flat, TAU, clamp, lerp, smooth, sun } from './engine.js';
import { MAP, ECON, TEAM, side } from './config.js';
import { merge as mergeParts } from './models.js';

export const SIZE = MAP.size, HALF = SIZE / 2, SEG = MAP.seg, CELL = SIZE / SEG, N1 = SEG + 1, EDGE = HALF - 24;

let seed = 20261203;
export const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- heightfield ---------- */
const raw0 = (x, z) => Math.sin(x * 0.029) * 3.2 + Math.cos(z * 0.025) * 3 + Math.sin((x + z) * 0.05) * 1.6 + Math.cos((x - z * 0.7) * 0.11) * 0.7 + Math.sin(x * 0.012 + 1.7) * Math.cos(z * 0.01 - 0.6) * 7;
// point-symmetric through the centre, so neither side gets better ground: each half uses its own terrain and the
// two halves blend across a 60 m band through the middle (h(x, z) === h(-x, -z) everywhere)
const raw = (x, z) => { const w = smooth(clamp((z + 30) / 60, 0, 1)); return raw0(x, z) * (1 - w) + raw0(-x, -z) * w; };
const FLAT = [
  ...MAP.bases.map(b => ({ x: b.x, z: b.z, r: 72 })),
  ...MAP.points.map(p => ({ x: p.x, z: p.z, r: 24 })),
].map(f => ({ ...f, h: raw(f.x, f.z) }));
/* ---------- map shapes (ADR 0039): a river with fords, or a ridge with passes, laid over the hills ---------- */
// the centre line: a gentle S-bend through the middle, odd in x, so the map stays point-symmetric. The config's
// capture points sit on it at the crossings
export const midZ = x => MAP.terrain === 'pass' ? -10 * Math.sin(x * 0.0125) : -12 * Math.sin(x * 0.0125) + 7 * Math.sin(x * 0.035);
export const WATER = MAP.terrain === 'river' ? -2.5 : null;   // the river's surface
// the river (ADR 0043): two gravel fords that stand just clear of the water, the flank crossings to points A and C on
// dry bank beyond them, and in the middle an island carrying point B, joined to each bank by a bridge. The channel widens to pass round the island
const FORDS = [[-110, 12], [110, 12]];                         // x, half-width of the dry gravel bar
const ISLAND = { r: 14, h: 1.1 };
const chanW = x => 11 + 19 * (1 - smooth(clamp((Math.abs(x) - 28) / 26, 0, 1)));   // channel half-width: 11, 30 at the island
// bridges run straight across (along z) from the bank to the island; mirrored, so the map stays fair
export const BRIDGES = MAP.terrain === 'river' ? [{ x: 0, z0: -44, z1: -11, w: 4.5 }, { x: 0, z0: 11, z1: 44, w: 4.5 }] : [];
const PASSES = [[-128, 18], [0, 10], [128, 18]];              // x, half-width of the pass floor: the middle one is narrower
const RIDGE = 26;
// 1 on a crossing, 0 away from every crossing, with an 8 m shoulder
// 1 on a ford's gravel bar, which is rounded: widest mid-river, narrowing towards the banks
function bar(x, z) { let g = 0; for (const [cx, w] of FORDS) g = Math.max(g, 1 - smooth(clamp((Math.hypot(x - cx, (z - midZ(x)) * 0.55) - w) / 8, 0, 1))); return g; }
function gap(x, list) { let g = 0; for (const [cx, w] of list) g = Math.max(g, 1 - smooth(clamp((Math.abs(x - cx) - w) / 8, 0, 1))); return g; }
// an uneven crest and flanks (even in x, so the two halves still mirror): peaks of about 20–34 m, 4–12 m of crest
const ridgeAt = (x, z) => {
  const top = RIDGE + 6 * Math.cos(x * 0.071) * Math.cos(x * 0.023) + 2.5 * Math.cos(x * 0.19), half = 8 + 4 * Math.cos(x * 0.045);
  const dz = Math.abs(z - midZ(x)), rough = 1 + 0.12 * Math.cos(x * 0.33) * Math.cos(dz * 0.41);
  return top * rough * (1 - smooth(clamp((dz - half) / 26, 0, 1))) * (1 - gap(x, PASSES));
};
function shape(x, z, h) {
  if (MAP.terrain === 'river') {
    const dz = Math.abs(z - midZ(x)), W = chanW(x);
    h = lerp(h, h * 0.25 + 2, 1 - smooth(clamp((dz - W - 29) / 20, 0, 1)));   // low, gentle banks along the corridor
    const bed = lerp(-5.5, WATER + 0.35, bar(x, z));                          // deep channel; a dry gravel bar at each ford
    h = lerp(h, bed, 1 - smooth(clamp((dz - W) / 10, 0, 1)));
    const di = Math.hypot(x, z);                                              // the island, with a beach all round
    return di < ISLAND.r + 7 ? lerp(ISLAND.h, h, smooth(clamp((di - ISLAND.r) / 7, 0, 1))) : h;
  }
  if (MAP.terrain === 'pass') return h + ridgeAt(x, z);
  return h;
}
// ground no unit can stand on: deep water, or the ridge's slopes and crest. Marked on the nav grid once, and checked
// when a unit you drive moves (ADR 0039)
export function terrainBlocked(x, z) {
  if (MAP.terrain === 'river') return Math.abs(z - midZ(x)) < chanW(x) + 11 && hgt(x, z) < WATER - 0.6 && !onBridge(x, z);   // only the channel: low ground elsewhere is dry
  if (MAP.terrain === 'pass') return ridgeAt(x, z) > 3.5;
  return false;
}
// on a bridge deck? (with a little margin past the rails, so nobody steps off the side into the river)
export function onBridge(x, z, m = 0) { for (const b of BRIDGES) if (Math.abs(x - b.x) < b.w + m && z > b.z0 - m && z < b.z1 + m) return b; return null; }
// the deck's height: a gentle arch from bank to island, between the ground heights at its two ends
function deckY(b, z) {
  if (b.y0 === undefined) { b.y0 = hgt(b.x, b.z0); b.y1 = hgt(b.x, b.z1); }
  const t = clamp((z - b.z0) / (b.z1 - b.z0), 0, 1);
  return lerp(b.y0, b.y1, t) + Math.sin(t * Math.PI) * 1.4;
}
// the surface sight travels over: ground, the river's surface, or a bridge deck (fog, ADR 0041/0043)
export function sightY(x, z) { const b = onBridge(x, z); return Math.max(hgt(x, z), WATER ?? -Infinity, b ? deckY(b, z) : -Infinity); }
export function hgt(x, z) {
  let h = raw(x, z);
  for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) h = lerp(f.h, h, smooth(clamp((d - f.r * 0.55) / (f.r * 0.45), 0, 1))); }
  h = shape(x, z, h);
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > HALF - 30) h += (e - (HALF - 30)) * 0.8;
  return h;
}
const G = new Float32Array(N1 * N1);
for (let iz = 0; iz < N1; iz++) for (let ix = 0; ix < N1; ix++) G[iz * N1 + ix] = hgt(ix * CELL - HALF, iz * CELL - HALF);
// exact height on the rendered triangles
export function groundY(x, z) {
  if (BRIDGES.length) { const b = onBridge(x, z); if (b) return Math.max(deckY(b, z), terrainY(x, z)); }   // walk on the deck (ADR 0043)
  return terrainY(x, z);
}
function terrainY(x, z) {
  const fx = clamp((x + HALF) / CELL, 0, SEG - 1e-4), fz = clamp((z + HALF) / CELL, 0, SEG - 1e-4), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
  const ha = G[iz * N1 + ix], hb = G[(iz + 1) * N1 + ix], hd = G[iz * N1 + ix + 1], hc = G[(iz + 1) * N1 + ix + 1];
  return u + v <= 1 ? ha + (hd - ha) * u + (hb - ha) * v : hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}
const cGrass = new THREE.Color(0x6f8045), cDry = new THREE.Color(0x98914f), cHigh = new THREE.Color(0xbc9c69), cDirt = new THREE.Color(0xa7875a), cOre = new THREE.Color(0x8a6a3a);
const cBed = new THREE.Color(0x2b5a66), cFord = new THREE.Color(0xcbb98a), cSand = new THREE.Color(0xb7a57a), cRock = new THREE.Color(0x7d7468), cSnow = new THREE.Color(0xe9ecef);
export function groundColor(x, z, h, out) {
  const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.05) * 0.5;
  out.copy(cGrass).lerp(cDry, clamp((h + 5) / 14 + n * 0.22, 0, 1));
  if (h > 7) out.lerp(cHigh, clamp((h - 7) / 7, 0, 1));
  // the river: a teal channel, pale gravel on the fords (shallow enough to see through), sand on the banks
  if (WATER !== null && h < WATER + 1.2 && Math.abs(z - midZ(x)) < chanW(x) + 12) out.lerp(h < WATER - 0.6 ? cBed : h < WATER ? cFord : cSand, h < WATER - 0.6 ? clamp((WATER - h) / 2, 0.5, 1) : 0.75);
  if (MAP.terrain === 'pass') { const r = ridgeAt(x, z); if (r > 2) out.lerp(cRock, clamp((r - 2) / 6, 0, 0.9)); if (h > 24) out.lerp(cSnow, clamp((h - 24) / 5, 0, 1)); }
  for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z), rr = f.r * (f.r > 50 ? 0.5 : 0.6); if (d < rr) out.lerp(cDirt, 0.7 * (1 - d / rr)); }
  for (const o of MAP.ore) { const d = Math.hypot(x - o.x, z - o.z); if (d < 16) out.lerp(cOre, 0.8 * (1 - d / 16)); }
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > EDGE) out.lerp(cHigh, clamp((e - EDGE) / 12, 0, 1));
  return out;
}

/* ---------- obstacles (trees, rocks, buildings) ---------- */
export const OBS = [];
const OG = new Map(), OC = 12;
const okey = (i, j) => i + ',' + j;
// gate: the side whose gate this is (it blocks only the other side); walls and gates are low cover for sight, as in C&C
export function addObs(x, z, r, top, ref, kind = ref ? 'building' : 'rock', gate) {
  const o = { x, z, r, top, ref, kind, gate, tall: kind !== 'wall' && kind !== 'gate' && top - groundY(x, z) > 1.6 };
  OBS.push(o);
  const k = okey(Math.floor(x / OC), Math.floor(z / OC));
  if (!OG.has(k)) OG.set(k, []);
  OG.get(k).push(o);
  navMark(o, 1); navVer++;
  return o;
}
export function removeObs(o) {
  const i = OBS.indexOf(o); if (i >= 0) OBS.splice(i, 1);
  const l = OG.get(okey(Math.floor(o.x / OC), Math.floor(o.z / OC)));
  if (l) { const j = l.indexOf(o); if (j >= 0) l.splice(j, 1); }
  navMark(o, -1); navVer++;
}
let navVer = 0;
export const navVersion = () => navVer;   // changes whenever a real obstacle is added or removed
export function eachObs(x, z, fn) {
  const i0 = Math.floor(x / OC), j0 = Math.floor(z / OC);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = OG.get(okey(i, j)); if (l) for (const o of l) fn(o); }
}

/* ---------- navigation: 2 m grid, clearance map, size-aware A* (ADR 0024) ---------- */
// BLOCK counts the obstacles overlapping each cell (the map edge counts as one). CLR is each cell's clearance:
// metres from its centre to the nearest blocked cell, so a path for a unit of radius r keeps to cells with CLR >= r.
// Both rebuild lazily after obstacles change. REG labels connected regions per size class, so an unreachable
// target is found without searching the whole map.
export const NC = 2, NN = Math.round(SIZE / NC);
// Gates (ADR 0030) block only the other team, so each team gets its own clearance map: CLRT[t] treats the other
// team's gates as blocked and its own as open. CLR points at the map of the team being planned for (use(team)).
const NCELL = NN * NN, TB = new Uint8Array(NCELL), BLOCK = new Int16Array(NCELL), GATE = [new Int16Array(NCELL), new Int16Array(NCELL)];
const CLRT = [new Float32Array(NCELL), new Float32Array(NCELL)];
let CLR = CLRT[0], curT = 0;
const nIdx = (x, z) => { const i = Math.floor((x + HALF) / NC), j = Math.floor((z + HALF) / NC); return i < 0 || j < 0 || i >= NN || j >= NN ? -1 : j * NN + i; };
const cellX = i => (i % NN) * NC - HALF + NC / 2, cellZ = i => Math.floor(i / NN) * NC - HALF + NC / 2;
for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) { const x = cellX(j * NN + i), z = cellZ(j * NN + i); if (Math.abs(x) > EDGE || Math.abs(z) > EDGE || terrainBlocked(x, z)) BLOCK[j * NN + i] = TB[j * NN + i] = 1; }
let dirty = true;
// impassable ground and the map edge, at nav resolution: a cheap check for units moved by hand (ADR 0039)
export const groundBlocked = (x, z) => { const k = nIdx(x, z); return k < 0 || TB[k] === 1; };
function navMark(o, d) {
  // every cell whose square the obstacle's circle overlaps
  const i0 = Math.floor((o.x - o.r + HALF) / NC), i1 = Math.floor((o.x + o.r + HALF) / NC), j0 = Math.floor((o.z - o.r + HALF) / NC), j1 = Math.floor((o.z + o.r + HALF) / NC);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
    const k = j * NN + i, dx = Math.max(0, Math.abs(cellX(k) - o.x) - NC / 2), dz = Math.max(0, Math.abs(cellZ(k) - o.z) - NC / 2);
    if (dx * dx + dz * dz < o.r * o.r) (o.gate === undefined ? BLOCK : GATE[o.gate])[k] += d;
  }
  dirty = true;
}
// two-pass chamfer distance transform (1, √2): metres from each cell centre to the nearest blocked cell's edge
function rebuild() {
  for (let t = 0; t < 2; t++) chamfer(CLRT[t], GATE[1 - t]);
  REG.clear(); dirty = false;
}
function chamfer(CLR, foe) {
  const INF = 1e6, D = 1.4142;
  for (let k = 0; k < NCELL; k++) CLR[k] = BLOCK[k] > 0 || foe[k] > 0 ? 0 : INF;
  // (#8) round obstacles: cells near one start from their exact distance to its edge, not to the edge of whole blocked
  // cells. Marking every cell a trunk's circle touched cost up to a cell either side, and closed 2.5-3.5 m gaps between
  // trees. A cell whose centre is inside the circle stays blocked; terrain and the map edge stay cell-based
  const seed = new Float32Array(NCELL).fill(INF), t = CLR === CLRT[0] ? 0 : 1;
  for (const o of OBS) {
    if (o.gate !== undefined && o.gate === t) continue;   // our own side's gates are open to us
    const reach = o.r + NC * 1.5, i0 = Math.max(0, Math.floor((o.x - reach + HALF) / NC)), i1 = Math.min(NN - 1, Math.floor((o.x + reach + HALF) / NC));
    const j0 = Math.max(0, Math.floor((o.z - reach + HALF) / NC)), j1 = Math.min(NN - 1, Math.floor((o.z + reach + HALF) / NC));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * NN + i, v = Math.hypot(cellX(k) - o.x, cellZ(k) - o.z) - o.r; if (v < seed[k]) seed[k] = v; }
  }
  for (let k = 0; k < NCELL; k++) if (seed[k] < INF) CLR[k] = TB[k] ? 0 : seed[k] <= 0 ? 0 : (seed[k] + NC / 2) / NC;   // in cell units, as below (×NC − NC/2 at the end)
  for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) {
    const k = j * NN + i; let v = CLR[k]; if (!v) continue;
    if (i > 0) v = Math.min(v, CLR[k - 1] + 1); if (j > 0) { v = Math.min(v, CLR[k - NN] + 1); if (i > 0) v = Math.min(v, CLR[k - NN - 1] + D); if (i < NN - 1) v = Math.min(v, CLR[k - NN + 1] + D); }
    CLR[k] = v;
  }
  for (let j = NN - 1; j >= 0; j--) for (let i = NN - 1; i >= 0; i--) {
    const k = j * NN + i; let v = CLR[k]; if (!v) continue;
    if (i < NN - 1) v = Math.min(v, CLR[k + 1] + 1); if (j < NN - 1) { v = Math.min(v, CLR[k + NN] + 1); if (i < NN - 1) v = Math.min(v, CLR[k + NN + 1] + D); if (i > 0) v = Math.min(v, CLR[k + NN - 1] + D); }
    CLR[k] = v;
  }
  for (let k = 0; k < NCELL; k++) if (CLR[k]) CLR[k] = CLR[k] * NC - NC / 2;
}
const ready = () => { if (dirty) rebuild(); };
const use = (team = 0) => { ready(); curT = side(team); CLR = CLRT[curT]; };   // one clearance map per side: allies' gates open for each other (ADR 0042)
// size classes: infantry share one; vehicles get their radius plus a little margin, rounded to 0.25 m
export const sizeClass = r => (r <= 0.6 ? 0.6 : Math.ceil((r + 0.3) * 4) / 4);
const REG = new Map(), QUEUE = new Int32Array(NCELL);
function regions(rad) {
  const key = curT * 100 + rad;
  let L = REG.get(key); if (L) return L;
  L = new Int32Array(NCELL); let id = 0;
  for (let k0 = 0; k0 < NCELL; k0++) {
    if (L[k0] || CLR[k0] < rad) continue;
    id++; L[k0] = id; let h = 0, t = 0; QUEUE[t++] = k0;
    while (h < t) {
      const k = QUEUE[h++], i = k % NN;
      if (i > 0 && !L[k - 1] && CLR[k - 1] >= rad) { L[k - 1] = id; QUEUE[t++] = k - 1; }
      if (i < NN - 1 && !L[k + 1] && CLR[k + 1] >= rad) { L[k + 1] = id; QUEUE[t++] = k + 1; }
      if (k >= NN && !L[k - NN] && CLR[k - NN] >= rad) { L[k - NN] = id; QUEUE[t++] = k - NN; }
      if (k < NCELL - NN && !L[k + NN] && CLR[k + NN] >= rad) { L[k + NN] = id; QUEUE[t++] = k + NN; }
    }
  }
  REG.set(key, L); return L;
}
const fits = (k, rad) => k >= 0 && CLR[k] >= rad;
// nearest cell (by rings) that fits, optionally restricted to one region
function nearestFit(k, rad, region, L) {
  if (k < 0) return -1;
  const ok = c => fits(c, rad) && (!region || L[c] === region);
  if (ok(k)) return k;
  const ci = k % NN, cj = Math.floor(k / NN);
  for (let r = 1; r < 40; r++) {
    let best = -1, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= NN || jj >= NN) continue;
      const c = jj * NN + ii, d = di * di + dj * dj; if (d < bd && ok(c)) { bd = d; best = c; }
    }
    if (best >= 0) return best;
  }
  return -1;
}
export function walkable(x, z, r = 0.45, team = 0) { use(team); return fits(nIdx(x, z), sizeClass(r)); }
export function clearance(x, z, team = 0) { use(team); const k = nIdx(x, z); return k < 0 ? 0 : CLR[k]; }
// can a unit of this size and team get next to (x, z)? False when the spot is walled in against it
export function reachable(ax, az, bx, bz, radius = 0.45, team = 0) {
  use(team); const rad = sizeClass(radius), L = regions(rad);
  const s = nearestFit(nIdx(ax, az), rad), t = nearestFit(nIdx(bx, bz), rad);
  return s >= 0 && t >= 0 && L[s] === L[t];
}
// true if a disc of radius rad can slide from a to b (samples every half cell)
function lineClear(ax, az, bx, bz, rad) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (NC * 0.5));
  for (let k = 1; k <= n; k++) { const t = k / n; if (!fits(nIdx(ax + (bx - ax) * t, az + (bz - az) * t), rad)) return false; }
  return true;
}
// A* on typed arrays: binary heap of (f, cell) with lazy deletion; octile heuristic; a soft cost keeps paths off walls
const gS = new Float32Array(NCELL), from = new Int32Array(NCELL), stamp = new Int32Array(NCELL), shut = new Int32Array(NCELL);
const HK = new Float32Array(NCELL * 8), HV = new Int32Array(NCELL * 8);   // room for every cell queued from all 8 neighbours
let run = 0, hn = 0;
function hpush(f, v) { let c = hn++; while (c > 0) { const p = (c - 1) >> 1; if (HK[p] <= f) break; HK[c] = HK[p]; HV[c] = HV[p]; c = p; } HK[c] = f; HV[c] = v; }
function hpop() {
  const top = HV[0], f = HK[--hn], v = HV[hn]; let c = 0;
  for (;;) { const l = 2 * c + 1; if (l >= hn) break; const m = l + 1 < hn && HK[l + 1] < HK[l] ? l + 1 : l; if (HK[m] >= f) break; HK[c] = HK[m]; HV[c] = HV[m]; c = m; }
  HK[c] = f; HV[c] = v; return top;
}
export const navStats = { searches: 0, expanded: 0, retargeted: 0 };
// waypoints (excluding the start) for a unit of radius `radius`, or null if it can't move at all.
// An unreachable target is replaced by the nearest reachable cell, so callers always get somewhere useful to go.
export function findPath(sx, sz, tx, tz, radius = 0.45, team = 0) {
  use(team);
  const rad = sizeClass(radius), L = regions(rad);
  const s = nearestFit(nIdx(sx, sz), rad); if (s < 0) return null;
  const region = L[s];
  let t = nIdx(clamp(tx, -EDGE, EDGE), clamp(tz, -EDGE, EDGE));
  let exact = fits(t, rad) && L[t] === region;
  if (!exact) { t = nearestFit(t, rad, region, L); navStats.retargeted++; if (t < 0) return null; }
  const gx = exact ? tx : cellX(t), gz = exact ? tz : cellZ(t);
  // final approach: a target that is open but too tight for this size (a refinery dock, a spot beside a building)
  // gets one last straight leg, and collision stops the unit wherever it touches
  const approach = !exact && Math.hypot(tx - gx, tz - gz) < 12 && lineClear(gx, gz, tx, tz, 0.01) ? { x: tx, z: tz } : null;
  if (lineClear(sx, sz, gx, gz, rad)) return approach ? [{ x: gx, z: gz }, approach] : [{ x: gx, z: gz }];
  navStats.searches++; run++; hn = 0;
  const tcx = t % NN, tcz = Math.floor(t / NN);
  const H = k => { const dx = Math.abs(k % NN - tcx), dz = Math.abs(Math.floor(k / NN) - tcz); return dx + dz - 0.586 * Math.min(dx, dz); };
  stamp[s] = run; gS[s] = 0; from[s] = -1; hpush(H(s), s);
  let found = false;
  while (hn) {
    const cur = hpop();
    if (shut[cur] === run) continue;
    shut[cur] = run; navStats.expanded++;
    if (cur === t) { found = true; break; }
    const ci = cur % NN, cj = (cur - ci) / NN;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= NN || jj >= NN) continue;
      const n = jj * NN + ii; if (CLR[n] < rad || shut[n] === run) continue;
      if (di && dj && (CLR[cj * NN + ii] < rad || CLR[jj * NN + ci] < rad)) continue;   // no corner cutting
      const wall = Math.max(0, rad + 2.5 - CLR[n]) * 0.6;   // prefer cells with room to spare
      const g = gS[cur] + (di && dj ? 1.4142 : 1) * (1 + wall);
      if (stamp[n] !== run || g < gS[n]) { stamp[n] = run; gS[n] = g; from[n] = cur; hpush(g + H(n), n); }
    }
  }
  if (!found) return null;   // can't happen inside one region, kept for safety
  const cells = []; for (let c = t; c !== -1 && c !== s; c = from[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map(c => ({ x: cellX(c), z: cellZ(c) }));
  if (pts.length) pts[pts.length - 1] = { x: gx, z: gz }; else pts.push({ x: gx, z: gz });
  // string-pull: from each point, jump to the furthest later point a disc of this size can reach in a straight line
  const out = []; let ax = sx, az = sz, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = Math.min(pts.length - 1, k + 60); m > k; m--) if (lineClear(ax, az, pts[m].x, pts[m].z, rad)) { far = m; break; }
    out.push(pts[far]); ax = pts[far].x; az = pts[far].z; k = far + 1;
  }
  if (approach) out.push(approach);
  return out;
}
// would an obstacle of radius r at (x, z) newly cut any of `points` off from `from` for a unit of radius `unitR` on
// `team`'s map? Points already cut off (say, by walls with no gate yet) don't count against a new structure.
export function wouldCutOff(x, z, r, from, points, unitR, team = 0) {
  const rad = sizeClass(unitR);
  const linked = () => { const L = regions(rad), s = nearestFit(nIdx(from.x, from.z), rad), home = s < 0 ? -1 : L[s]; return points.map(p => { const k = nearestFit(nIdx(p.x, p.z), rad); return home >= 0 && k >= 0 && L[k] === home; }); };
  use(team); const before = linked();
  const o = { x, z, r }; navMark(o, 1); use(team);
  const after = linked();
  navMark(o, -1);
  return before.some((b, i) => b && !after[i]);
}
// which of `points` can't be reached from `from` right now (walls, for the "sealed in" warning)
export function cutOffNow(from, points, unitR, team = 0) {
  use(team); const rad = sizeClass(unitR), L = regions(rad), s = nearestFit(nIdx(from.x, from.z), rad), home = s < 0 ? -1 : L[s];
  return points.filter(p => { const k = nearestFit(nIdx(p.x, p.z), rad); return home < 0 || k < 0 || L[k] !== home; });
}

/* ---------- ray queries ---------- */
export function raySph(o, d, cx, cy, cz, r) { const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, h = b * b - c; return h < 0 ? -1 : -b - Math.sqrt(h); }
export function rayGround(o, d, max) {
  let step = 0.8;
  for (let t = 0.5; t < max; t += step) {
    const x = o.x + d.x * t, z = o.z + d.z * t;
    if (o.y + d.y * t < groundY(x, z)) { let a = t - step, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m < groundY(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return b; }
    step = Math.min(2.5, 0.8 + t * 0.008);
  }
  return -1;
}
// returns {t, ref} for the first obstacle the ray enters below its top
export function rayObs(o, d, max) {
  let best = max, ref = null; const a = d.x * d.x + d.z * d.z; if (a < 1e-6) return { t: best, ref };
  for (const b of OBS) {
    const k = b.ref ? 0.85 : 0.6, ox = o.x - b.x, oz = o.z - b.z, bb = ox * d.x + oz * d.z, c = ox * ox + oz * oz - b.r * b.r * k, h = bb * bb - a * c;
    if (h < 0) continue; const t = (-bb - Math.sqrt(h)) / a;
    if (t > 0.3 && t < best && o.y + d.y * t < b.top) { best = t; ref = b.ref || null; }
  }
  return { t: best, ref };
}
export function los(a, b, ignore, eyeA = 1.6, eyeB = 1.3) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
  for (const o of OBS) {
    if (!o.tall || (ignore && (o.ref === ignore || o.ref === ignore.self))) continue;
    const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / L2; if (t < 0.04 || t > 0.96) continue;
    const px = a.x + dx * t - o.x, pz = a.z + dz * t - o.z;
    if (px * px + pz * pz < o.r * o.r * 0.55) return false;
  }
  for (let i = 1; i < 6; i++) { const t = i / 6; if (groundY(a.x + dx * t, a.z + dz * t) > lerp(a.y + eyeA, b.y + eyeB, t)) return false; }
  return true;
}

/* ---------- ore fields & capture points (runtime state) ---------- */
export const ORE = MAP.ore.map((o, i) => ({ id: i, x: o.x, z: o.z, r: 11, amt: ECON.oreFieldAmount, max: ECON.oreFieldAmount, crystals: [], mesh: null }));
export const POINTS = MAP.points.map(p => ({ ...p, y: 0, own: -1, prog: 0 }));
export function oreAt(x, z, pad = 0) { for (const f of ORE) if (Math.hypot(x - f.x, z - f.z) < f.r + pad) return f; return null; }

const dummy = new THREE.Object3D();
function inst(geo, mat, list, fn, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  m.count = list.length;
  list.forEach((t, i) => { fn(t); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
}
function clearSpot(x, z, pad) {
  if (Math.abs(x) > EDGE - 6 || Math.abs(z) > EDGE - 6) return false;
  if (terrainBlocked(x, z) || (WATER !== null && hgt(x, z) < WATER + 0.8) || onBridge(x, z, pad + 3)) return false;
  for (const f of FLAT) if (Math.hypot(x - f.x, z - f.z) < f.r * (f.r > 50 ? 0.85 : 1) + pad) return false;
  for (const f of ORE) if (Math.hypot(x - f.x, z - f.z) < f.r + 6) return false;
  for (const o of OBS) if (Math.hypot(x - o.x, z - o.z) < o.r + 3) return false;
  return true;
}
function labelTex(txt) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(12,16,20,.8)'; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 68px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const oreDummyCol = new THREE.Color();
export let terrain = null;
export const trees = [];

export function buildWorld() {
  const tgeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tgeo.rotateX(-Math.PI / 2);
  const tp = tgeo.attributes.position, col = new Float32Array(tp.count * 3), c = new THREE.Color();
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), h = G[i]; tp.setY(i, h); groundColor(x, z, h, c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  tgeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); tgeo.computeVertexNormals();
  terrain = new THREE.Mesh(tgeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }));
  terrain.receiveShadow = true; scene.add(terrain);
  { const sh = new THREE.Shape([new THREE.Vector2(-1600, -1600), new THREE.Vector2(1600, -1600), new THREE.Vector2(1600, 1600), new THREE.Vector2(-1600, 1600)]), H2 = HALF - 1;
    sh.holes.push(new THREE.Path([new THREE.Vector2(-H2, -H2), new THREE.Vector2(-H2, H2), new THREE.Vector2(H2, H2), new THREE.Vector2(H2, -H2)]));
    const outer = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), flat(0xb39566)); outer.position.y = 9; scene.add(outer); }

  // the river's surface (ADR 0043): a strip that follows the channel, 2 m apart, each vertex knowing the water's depth
  // there. The shader colours by depth (pale and clear in the shallows, deep teal in the channel), rims every shore
  // with foam, drifts small ripples across it, mirrors more sky at grazing angles, catches the sun, and is darkened by
  // the fog of war like the ground (fog.js hands it the fog texture)
  if (WATER !== null) {
    const wg = new THREE.PlaneGeometry(SIZE, 110, SEG * 2, 55).rotateX(-Math.PI / 2), wp = wg.attributes.position, depth = new Float32Array(wp.count);
    for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), z = wp.getZ(i) + midZ(x); wp.setZ(i, z); wp.setY(i, WATER); depth[i] = Math.abs(z - midZ(x)) < chanW(x) + 12 ? WATER - hgt(x, z) : -1; }   // only the channel: hollows beyond it stay dry
    wg.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, sunDir: { value: sun.position.clone().normalize() }, fogTex: { value: null }, fogAmt: { value: 1 }, fogHalf: { value: HALF }, fogSize: { value: SIZE } }]),
      vertexShader: `attribute float depth; varying float vDepth; varying vec3 vWorld; varying vec2 vFogUV; uniform float fogHalf, fogSize;
        #include <fog_pars_vertex>
        void main() { vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vFogUV = (wp.xz + fogHalf) / fogSize;
          vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float time, fogAmt; uniform vec3 sunDir; uniform sampler2D fogTex; varying float vDepth; varying vec3 vWorld; varying vec2 vFogUV;
        #include <fog_pars_fragment>
        float wave(vec2 p) { return sin(p.x * 0.9 + time * 1.3) * 0.5 + sin(p.y * 1.3 - time * 0.9 + p.x * 0.4) * 0.35 + sin((p.x + p.y) * 2.1 + time * 2.2) * 0.15; }
        void main() {
          if (vDepth < 0.0) discard;
          vec2 p = vWorld.xz; float e = 0.4, h0 = wave(p), hx = wave(p + vec2(e, 0.0)), hz = wave(p + vec2(0.0, e));
          vec3 n = normalize(vec3(-(hx - h0) / e * 0.14, 1.0, -(hz - h0) / e * 0.14)), V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0), d = clamp(vDepth / 4.0, 0.0, 1.0);
          vec3 col = mix(vec3(0.45, 0.64, 0.58), vec3(0.06, 0.22, 0.29), d);
          col = mix(col, vec3(0.72, 0.82, 0.88), fres * 0.6);
          col += vec3(1.0, 0.95, 0.8) * pow(max(dot(reflect(-sunDir, n), V), 0.0), 160.0) * 0.45;
          float foam = smoothstep(0.4, 0.0, vDepth) * (0.65 + 0.35 * sin(time * 2.0 + p.x * 0.7 + p.y * 0.5));
          col = mix(col, vec3(0.94, 0.96, 0.93), foam * 0.75);
          float a = clamp(mix(0.3, 0.9, d) + foam * 0.35 + fres * 0.2, 0.0, 0.95);
          col *= mix(1.0, mix(0.22, 1.0, texture2D(fogTex, vFogUV).r), fogAmt);
          gl_FragColor = vec4(col, a);
          #include <fog_fragment>
        }`,
    });
    mat.userData.fogOfWar = true;   // fog.js shares its fog texture and strength with it
    const water = new THREE.Mesh(wg, mat); water.renderOrder = 1; water.frustumCulled = false;
    water.onBeforeRender = () => { mat.uniforms.time.value = performance.now() / 1000; };
    scene.add(water);
  }

  // bridges (ADR 0043): plank decks with kerbs, rails and posts, on stone piers; one merged mesh for them all
  if (BRIDGES.length) {
    const parts = [], box = (w, h, d, col, x, y, z, rx = 0) => parts.push({ geo: new THREE.BoxGeometry(w, h, d), col, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1)) });
    for (const b of BRIDGES) {
      const L = b.z1 - b.z0, n = 14, seg = L / n;
      for (let i = 0; i < n; i++) {
        const za = b.z0 + i * seg, zb = za + seg, ya = deckY(b, za), yb = deckY(b, zb), zm = (za + zb) / 2, ym = (ya + yb) / 2, tilt = -Math.atan2(yb - ya, seg), len = Math.hypot(seg, yb - ya) + 0.05;
        box(b.w * 2, 0.35, len, 0x7a5c3e, b.x, ym - 0.18, zm, tilt);                                   // planks
        for (const sx of [-1, 1]) {
          box(0.35, 0.3, len, 0x8f8a80, b.x + sx * (b.w - 0.1), ym + 0.1, zm, tilt);                   // stone kerb
          box(0.12, 0.12, len, 0x5b4632, b.x + sx * (b.w - 0.1), ym + 1.0, zm, tilt);                  // hand rail
          box(0.16, 0.9, 0.16, 0x5b4632, b.x + sx * (b.w - 0.1), ym + 0.55, za + 0.1);                 // post
        }
      }
      for (const t of [0.3, 0.62]) {                                                                   // piers down to the riverbed
        const z = lerp(b.z0, b.z1, t), top = deckY(b, z) - 0.35, bed = Math.min(terrainY(b.x - 2.5, z), terrainY(b.x + 2.5, z)) - 0.5;
        box(b.w * 2 + 0.8, 0.5, 1.6, 0x8f8a80, b.x, top - 0.25, z);
        for (const sx of [-1, 1]) box(1.3, top - bed, 1.3, 0x7e796f, b.x + sx * (b.w - 1), (top + bed) / 2, z);
      }
    }
    const mesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
    mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  }

  // trees & rocks (seeded, so every match has the same map)
  const rocks = [];
  // every tree and rock comes as a pair mirrored through the centre, like the terrain
  const tree = (x, z, s, r) => { trees.push({ x, z, s, r }); addObs(x, z, 0.9 * s, groundY(x, z) + 6.6 * s, null, 'tree'); };
  const rock = (x, z, s, r) => { rocks.push({ x, z, s, r }); addObs(x, z, s * 0.95, groundY(x, z) + s * 1.05); };
  for (let k = 0; k < MAP.woods; k++) {
    const cx = rnd() * SIZE * 0.86 - SIZE * 0.43, cz = rnd() * SIZE * 0.86 - SIZE * 0.43, n = 3 + rnd() * 9 | 0;
    for (let m = 0; m < n; m++) { const a = rnd() * TAU, d = rnd() * 16, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.8 + rnd() * 0.7, r = rnd() * TAU; if (clearSpot(x, z, 4) && clearSpot(-x, -z, 4)) { tree(x, z, s, r); tree(-x, -z, s, r + Math.PI); } }
  }
  for (let k = 0; k < MAP.rocks; k++) { const x = rnd() * SIZE * 0.88 - SIZE * 0.44, z = rnd() * SIZE * 0.88 - SIZE * 0.44, s = 0.7 + rnd() * 1.5, r = rnd() * TAU; if (clearSpot(x, z, 2) && clearSpot(-x, -z, 2)) { rock(x, z, s, r); rock(-x, -z, s, r + Math.PI); } }
  // rocks around the capture points: A's mirror onto C, and B's onto itself
  const ringRocks = (p, n, a0) => { for (let k = 0; k < n; k++) { const a = a0 + k / 4 * TAU, d = 13.5 + rnd() * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = 1.5 + rnd() * 0.6, r = rnd() * TAU; rock(x, z, s, r); rock(-x, -z, s, r + Math.PI); } };
  ringRocks(POINTS[0], 4, 0.4); if (!BRIDGES.length) ringRocks(POINTS[1], 2, 1.4);   // on the river, B's island keeps its bridgeheads clear
  // sandbag emplacements: low cover that doesn't block sight. Two arcs at each capture point facing the bases,
  // plus mirrored pairs in the field, so the map stays fair (ADR 0025)
  const bags = [], arc = (cx, cz, face) => {
    for (let k = -2; k <= 2; k++) {
      const a = face + k * 0.32, x = cx + Math.sin(a) * 4.5 - Math.sin(face) * 4.5, z = cz + Math.cos(a) * 4.5 - Math.cos(face) * 4.5;
      for (let h = 0; h < 2; h++) bags.push({ x, z, y: h * 0.34, r: a + (h ? 0.25 : 0) });
      if (k % 2 === 0) addObs(x, z, 0.75, groundY(x, z) + 0.75, null, 'sandbag');
    }
  };
  POINTS.forEach(p => { arc(p.x, p.z - 7, Math.PI); arc(p.x, p.z + 7, 0); });
  for (const [x, z] of MAP.bags) if (clearSpot(x, z, 2) && clearSpot(-x, -z, 2)) { arc(x, z, Math.PI); arc(-x, -z, 0); }
  inst(new THREE.BoxGeometry(0.95, 0.36, 0.5).translate(0, 0.18, 0), flat(0x9c8a62), bags, t => { dummy.position.set(t.x, groundY(t.x, t.z) + t.y, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.setScalar(1); });
  const placeTree = t => { dummy.position.set(t.x, groundY(t.x, t.z) - 0.1, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.setScalar(t.s); };
  inst(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 5).translate(0, 0.9, 0), flat(0x5b4330), trees, placeTree);
  inst(new THREE.ConeGeometry(1.9, 4.2, 7).translate(0, 3.5, 0), flat(0x4b5f35), trees, placeTree);
  inst(new THREE.ConeGeometry(1.35, 3.1, 7).translate(0, 5.3, 0), flat(0x5c7242), trees, placeTree);
  inst(new THREE.DodecahedronGeometry(1, 0), flat(0x8e8473), rocks, t => { dummy.position.set(t.x, groundY(t.x, t.z) + t.s * 0.25, t.z); dummy.rotation.set(t.r, t.r * 2, 0); dummy.scale.set(t.s * 1.2, t.s * 0.8, t.s); });

  // ore crystals
  const crystalGeo = new THREE.OctahedronGeometry(1, 0).scale(0.6, 1.4, 0.6);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, emissive: 0x6a4200, emissiveIntensity: 0.5, flatShading: true, roughness: 0.4, metalness: 0.1 });
  for (const f of ORE) {
    for (let k = 0; k < 42; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * (f.r - 1), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; f.crystals.push({ x, z, s: 0.5 + rnd() * 0.9, r: rnd() * TAU, tilt: (rnd() - 0.5) * 0.6 }); }
    f.mesh = inst(crystalGeo, crystalMat, f.crystals, () => {}, false);
    f.mesh.castShadow = true;
    updateOre(f);
  }

  // capture points
  POINTS.forEach(p => {
    p.y = groundY(p.x, p.z);
    p.disc = new THREE.Mesh(new THREE.CircleGeometry(10, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2e6cc, transparent: true, opacity: 0.14, depthWrite: false }));
    p.disc.position.set(p.x, p.y + 0.07, p.z); scene.add(p.disc);
    p.ring = new THREE.Mesh(new THREE.TorusGeometry(10, 0.13, 6, 80).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2e6cc }));
    p.ring.position.set(p.x, p.y + 0.15, p.z); scene.add(p.ring);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8, 6), flat(0x3a3a3a)); pole.position.set(p.x, p.y + 4, p.z); pole.castShadow = true; scene.add(pole); p.pole = pole;
    p.flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5).translate(1.3, 0, 0), new THREE.MeshStandardMaterial({ color: 0xf2e6cc, side: THREE.DoubleSide, roughness: 1 }));
    p.flag.position.set(p.x, p.y + 2, p.z); scene.add(p.flag);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(p.n), fog: false, depthWrite: false }));
    sp.scale.set(3.4, 3.4, 1); sp.position.set(p.x, p.y + 10.5, p.z); scene.add(sp); p.label = sp;
  });
}
// shrink crystals as the field is mined
export function updateOre(f) {
  const frac = f.amt / f.max;
  f.crystals.forEach((c, i) => {
    const vis = i / f.crystals.length < frac * 1.05 + 0.02;
    const s = vis ? c.s * (0.55 + 0.45 * frac) : 0.0001;
    dummy.position.set(c.x, groundY(c.x, c.z) + 0.3 * s, c.z); dummy.rotation.set(c.tilt, c.r, c.tilt * 0.5); dummy.scale.setScalar(s); dummy.updateMatrix();
    f.mesh.setMatrixAt(i, dummy.matrix);
  });
  f.mesh.instanceMatrix.needsUpdate = true;
}
export const TEAMCOL = TEAM.map(t => t.color);
