// Map editor: the map being edited and every change to it (ADR 0051). No DOM and no drawing here: ui.js and view.js
// call these. Terrain edits go straight into the live terrain's arrays (terrain.js); objects are the map's own lists.
import { makeTerrain, levelPad, BASE_PAD, POINT_PAD } from '../terrain.js';
import { MAP_FORMAT, VS2_DEFAULT, checkMap, packHeights } from '../mapdata.js';
import { clamp, smooth } from '../engine.js';

export const TOOLS = {
  select: { name: 'Select and move', group: 'Select', key: 'V', help: 'Drag bases, capture points, ore, sandbags, scenery and bridges. Delete removes, R turns sandbags. Right-drag turns the view, middle-drag or Shift+right-drag pans, the wheel zooms; WASD pans, Q and E turn.' },
  raise: { name: 'Raise', group: 'Terrain', key: '1', brush: true, help: 'Hold to raise the ground.' },
  lower: { name: 'Lower', group: 'Terrain', key: '2', brush: true, help: 'Hold to lower the ground.' },
  smooth: { name: 'Smooth', group: 'Terrain', key: '3', brush: true, help: 'Evens out bumps and steps.' },
  flatten: { name: 'Flatten', group: 'Terrain', key: '4', brush: true, help: 'Levels the ground to the height where you start.' },
  water: { name: 'Water', group: 'Water', key: '5', brush: true, help: 'Paints where water is drawn. It shows only where the ground is below the water level, so lower the ground for a river bed. Water 0.6 m deep or more can\'t be crossed; shallower is a ford.' },
  dry: { name: 'Dry', group: 'Water', key: '6', brush: true, help: 'Removes water.' },
  cliff: { name: 'Cliff', group: 'Cliffs', key: '7', brush: true, help: 'Marks ground nothing can cross: ridges and rock faces. It draws as rock.' },
  uncliff: { name: 'Clear cliff', group: 'Cliffs', key: '8', brush: true, help: 'Makes cliff ground passable again.' },
  ore: { name: 'Ore field', group: 'Objects', key: 'O', help: 'Click to place an ore field for harvesters.' },
  bags: { name: 'Sandbags', group: 'Objects', key: 'B', help: 'Click to place a sandbag arc, facing the nearer base. Select it and press R to turn it.' },
  bridge: { name: 'Bridge', group: 'Objects', key: 'G', help: 'Click one bank, then the other. Bridges carry units over deep water.' },
  trees: { name: 'Trees', group: 'Scenery', key: 'T', brush: true, help: 'Hold to plant trees. They block movement and sight.' },
  rocks: { name: 'Rocks', group: 'Scenery', key: 'K', help: 'Click to place a rock.' },
  erase: { name: 'Erase scenery', group: 'Scenery', key: 'X', brush: true, help: 'Removes trees and rocks under the brush.' },
};

// symmetry: every edit is copied to its twin spot, so neither side gets better ground. Rotate turns the map half a turn
// about its centre (the shipped maps); mirror reflects it across the east-west midline, so north and south swap and
// left stays left. Each mode says where a point, an angle and a grid vertex go, and where a spot that is its own twin
// must stay (the centre, or the midline)
export const SYMS = {
  rotate: { name: 'Rotate 180°', pt: (x, z) => [-x, -z], ang: a => a + Math.PI, fix: () => [0, 0], vtx: (i, j, n) => [n - i, n - j] },
  mirror: { name: 'Mirror north–south', pt: (x, z) => [x, -z], ang: a => Math.PI - a, fix: x => [x, 0], vtx: (i, j, n) => [i, n - j] },
};
const symOf = S => SYMS[S.sym] || null;
const TAU = Math.PI * 2, wrap = a => ((a % TAU) + TAU) % TAU;
const ok = (...v) => v.every(Number.isFinite);
export const newId = () => 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const copy = o => JSON.parse(JSON.stringify(o));
const r2 = v => Math.round(v * 100) / 100;

// a new map: flat or rolling ground (point-symmetric), the usual bases, points and ore, no scenery
export function blankMap(kind = 'flat') {
  const N1 = 111, H = new Float32Array(N1 * N1);
  for (let j = 0; j < N1; j++) for (let i = 0; i < N1; i++) {
    const x = i * 4 - 220, z = j * 4 - 220;
    H[j * N1 + i] = kind === 'hills' ? 3.5 * Math.cos(0.021 * x + 0.013 * z) + 2.2 * Math.sin(0.017 * x) * Math.sin(0.023 * z) + 1.4 * Math.cos(0.043 * x - 0.037 * z) : 1;
  }
  const m = { format: MAP_FORMAT, name: 'New map', blurb: '', size: 440, seg: 110, bases: [{ x: 0, z: -170 }, { x: 0, z: 170 }],
    points: [{ n: 'A', x: -110, z: 0 }, { n: 'B', x: 0, z: 0 }, { n: 'C', x: 110, z: 0 }],
    ore: [{ x: 58, z: -148 }, { x: -58, z: 148 }, { x: -66, z: -62 }, { x: 66, z: 62 }], heights: packHeights(H), water: null, cliff: '', bridges: [], bags: [], trees: [], rocks: [] };
  if (kind === 'hills') { const T = makeTerrain(m); for (const b of m.bases) levelPad(T, b.x, b.z, 40, BASE_PAD); for (const p of m.points) levelPad(T, p.x, p.z, 12, POINT_PAD); Object.assign(m, T.pack()); }
  return m;
}

// the editing session: the map's lists (S.m) and its live terrain (S.T)
export function openMap(map, { id = null, from = null } = {}) {
  const m = copy(map);
  for (const k of ['bridges', 'bags', 'trees', 'rocks']) m[k] = m[k] || [];
  const S = { m, T: makeTerrain(m), id, from, sym: 'rotate', levelPads: true, waterLevel: m.water ? m.water.level : -2.5, undo: [], redo: [], dirty: false, version: 0, rev: map.rev || 0 };
  Object.defineProperty(S, 'mirror', { get: () => S.sym !== 'off' });   // any symmetry at all
  S.sym = detectSymmetry(S);
  return S;
}
// the map as it would be saved
export function mapOf(S) {
  const { m, T } = S, out = { ...copy(m), ...T.pack(), format: MAP_FORMAT };
  delete out.key; delete out.draft; delete out.rev; delete out.saved;   // the browser's bookkeeping isn't part of the map
  if (!out.vs2) delete out.vs2;
  return out;
}

/* ---------- undo ---------- */
export function snapshot(S) {
  S.undo.push({ G: S.T.G.slice(), WET: S.T.WET.slice(), CLIFF: S.T.CLIFF.slice(), level: S.T.level, m: copy(S.m) });
  if (S.undo.length > 40) S.undo.shift();
  S.redo.length = 0;
}
function restore(S, from, to) {
  const s = from.pop(); if (!s) return false;
  to.push({ G: S.T.G.slice(), WET: S.T.WET.slice(), CLIFF: S.T.CLIFF.slice(), level: S.T.level, m: copy(S.m) });
  S.T.G.set(s.G); S.T.WET.set(s.WET); S.T.CLIFF.set(s.CLIFF); S.T.level = s.level; S.m = s.m;
  syncTerrain(S); changed(S); return true;
}
export const undo = S => restore(S, S.undo, S.redo);
export const redo = S => restore(S, S.redo, S.undo);
export function changed(S) { S.dirty = true; S.version++; }
// after the lists change: the terrain's pads, ore stains and bridges follow them
export function syncTerrain(S) { const { m, T } = S; T.setPads(m.bases, m.points); T.setOre(m.ore); T.setBridges(m.bridges); T.resetDecks(); }

/* ---------- brushes ---------- */
// the weight of a brush at (x, z): smooth falloff from the centre, and from its mirror through the map's centre
function weight(S, x, z, bx, bz, R) {
  const f = d => d >= R ? 0 : 1 - smooth(d / R), Y = symOf(S);
  let w = f(Math.hypot(x - bx, z - bz));
  if (Y) { const [tx, tz] = Y.pt(bx, bz); w = Math.max(w, f(Math.hypot(x - tx, z - tz))); }
  return w;
}
// the grid vertices a brush touches: [i0, j0, i1, j1] around the brush and its mirror
function span(S, bx, bz, R) {
  const { CELL, HALF, SEG } = S.T, box = (x, z) => [Math.floor((x - R + HALF) / CELL), Math.floor((z - R + HALF) / CELL), Math.ceil((x + R + HALF) / CELL), Math.ceil((z + R + HALF) / CELL)];
  const Y = symOf(S), a = box(bx, bz), b = Y ? box(...Y.pt(bx, bz)) : a;
  return [clamp(Math.min(a[0], b[0]), 0, SEG), clamp(Math.min(a[1], b[1]), 0, SEG), clamp(Math.max(a[2], b[2]), 0, SEG), clamp(Math.max(a[3], b[3]), 0, SEG)];
}
// one step of a terrain brush; returns the vertex span changed (to redraw), or null
export function brush(S, tool, bx, bz, R, strength, dt, target) {
  if (!ok(bx, bz, R, strength, dt) || R <= 0) return null;
  if (tool === 'flatten' && !ok(target)) return null;
  const { G, WET, CLIFF, N1, CELL, HALF, CNN } = S.T, Y = symOf(S);
  if (tool === 'cliff' || tool === 'uncliff') {
    const v = tool === 'cliff' ? 1 : 0, lo = (c, r) => clamp(Math.floor((c - r + HALF) / 2), 0, CNN - 1), hi = (c, r) => clamp(Math.ceil((c + r + HALF) / 2), 0, CNN - 1);
    for (const [cx, cz] of Y ? [[bx, bz], Y.pt(bx, bz)] : [[bx, bz]]) for (let j = lo(cz, R); j <= hi(cz, R); j++) for (let i = lo(cx, R); i <= hi(cx, R); i++) {
      const x = i * 2 - HALF + 1, z = j * 2 - HALF + 1; if (Math.hypot(x - cx, z - cz) < R) CLIFF[j * CNN + i] = v;
    }
    return span(S, bx, bz, R + 6);
  }
  const sp = span(S, bx, bz, R), [i0, j0, i1, j1] = sp;
  if (tool === 'water' || tool === 'dry') {
    if (tool === 'water' && S.T.level === null) S.T.level = S.waterLevel;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (weight(S, i * CELL - HALF, j * CELL - HALF, bx, bz, R) > 0.25) WET[j * N1 + i] = tool === 'water' ? 1 : 0;
    if (!WET.some(v => v)) S.T.level = null;
    return [i0 - 1, j0 - 1, i1 + 1, j1 + 1];
  }
  const rate = strength * dt * 6;   // metres a second at the centre, at full strength
  const old = tool === 'smooth' ? G.slice() : null;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * N1 + i, w = weight(S, i * CELL - HALF, j * CELL - HALF, bx, bz, R); if (!w) continue;
    if (tool === 'raise') G[k] += rate * w;
    else if (tool === 'lower') G[k] -= rate * w;
    else if (tool === 'flatten') G[k] += (target - G[k]) * clamp(rate * w * 0.5, 0, 1);
    else if (tool === 'smooth') {
      let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < N1 && jj < N1) { s += old[jj * N1 + ii]; n++; } }
      G[k] += (s / n - G[k]) * clamp(rate * w * 0.4, 0, 1);
    }
    G[k] = clamp(G[k], -30, 60);
  }
  S.T.resetDecks();
  return [i0 - 1, j0 - 1, i1 + 1, j1 + 1];
}
// the water level for the whole map
export function setWaterLevel(S, v) { if (!ok(v)) return; v = clamp(v, -20, 40); S.waterLevel = v; if (S.T.level !== null) S.T.level = v; }

/* ---------- objects ---------- */
// every object the select tool can pick, as { kind, list, i, x, z }
export function objects(S) {
  const { m } = S, out = [];
  m.bases.forEach((b, i) => out.push({ kind: 'base', i, x: b.x, z: b.z, r: 12 }));
  m.points.forEach((p, i) => out.push({ kind: 'point', i, x: p.x, z: p.z, r: 10 }));
  m.ore.forEach((o, i) => out.push({ kind: 'ore', i, x: o.x, z: o.z, r: 11 }));
  m.bags.forEach((b, i) => out.push({ kind: 'bags', i, x: b[0], z: b[1], r: 5 }));
  m.rocks.forEach((t, i) => out.push({ kind: 'rocks', i, x: t[0], z: t[1], r: Math.max(2, t[2] * 1.2) }));
  m.trees.forEach((t, i) => out.push({ kind: 'trees', i, x: t[0], z: t[1], r: 2 }));
  m.bridges.forEach((b, i) => out.push({ kind: 'bridge', i, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, r: Math.max(4, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2) }));
  (m.vs2 || VS2_DEFAULT).bases.forEach((b, i) => out.push({ kind: 'vs2base', i, x: b.x, z: b.z, r: 10 }));
  (m.vs2 || VS2_DEFAULT).ore.forEach((o, i) => out.push({ kind: 'vs2ore', i, x: o.x, z: o.z, r: 9 }));
  return out;
}
const PRIO = { point: 0, base: 1, vs2base: 2, ore: 3, vs2ore: 4, bridge: 5, bags: 6, rocks: 7, trees: 8 };
export function pick(S, x, z) {
  let best = null, bd = Infinity;
  for (const o of objects(S)) {
    let d = Math.hypot(o.x - x, o.z - z);
    if (o.kind === 'bridge') { const b = S.m.bridges[o.i], L = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) || 1, t = clamp(((x - b.x0) * (b.x1 - b.x0) + (z - b.z0) * (b.z1 - b.z0)) / (L * L), 0, 1); d = Math.hypot(b.x0 + (b.x1 - b.x0) * t - x, b.z0 + (b.z1 - b.z0) * t - z) - b.w; }
    if (d > o.r) continue;
    const score = d + PRIO[o.kind] * 0.5;
    if (score < bd) { bd = score; best = o; }
  }
  return best;
}
// an object's position record. The 1v2 spots of a map that has none of its own are the defaults: they're copied into
// the map before anything can change them (the defaults themselves are shared by every map)
const pos = (S, o) => {
  const m = S.m;
  if ((o.kind === 'vs2base' || o.kind === 'vs2ore') && !m.vs2) m.vs2 = copy(VS2_DEFAULT);
  const v2 = m.vs2 || VS2_DEFAULT;
  if (o.kind === 'base') return m.bases[o.i]; if (o.kind === 'point') return m.points[o.i]; if (o.kind === 'ore') return m.ore[o.i];
  if (o.kind === 'vs2base') return v2.bases[o.i]; if (o.kind === 'vs2ore') return v2.ore[o.i];
  return null;
};
const LIST = { bags: 'bags', rocks: 'rocks', trees: 'trees', bridge: 'bridges', ore: 'ore' };
// the object's twin under the symmetry, if it has one: the other base always; for anything else, the one standing at
// its twin spot. A point at its own twin spot (B at the centre when rotating; on the midline when mirroring) has none
export function twin(S, o) {
  const Y = symOf(S); if (!Y) return null;
  if (o.kind === 'base') return { kind: 'base', i: 1 - o.i };
  if (o.kind === 'vs2base' || o.kind === 'vs2ore') return null;
  const at = (x, z) => Y.pt(x, z);
  if (o.kind === 'point') {
    const p = S.m.points[o.i], [tx, tz] = at(p.x, p.z);
    if (Math.hypot(tx - p.x, tz - p.z) < 1) return null;
    const i = S.m.points.findIndex((q, k) => k !== o.i && Math.hypot(q.x - tx, q.z - tz) < 1);
    return i >= 0 ? { kind: 'point', i } : null;
  }
  const list = S.m[LIST[o.kind]], b = list[o.i];
  if (o.kind === 'bridge') {
    const [ax0, az0] = at(b.x0, b.z0), [ax1, az1] = at(b.x1, b.z1);
    for (let i = 0; i < list.length; i++) { if (i === o.i) continue; const a = list[i];
      if (Math.hypot(a.x0 - ax0, a.z0 - az0) + Math.hypot(a.x1 - ax1, a.z1 - az1) < 1 || Math.hypot(a.x0 - ax1, a.z0 - az1) + Math.hypot(a.x1 - ax0, a.z1 - az0) < 1) return { kind: o.kind, i }; }
    return null;
  }
  const [bx, bz] = o.kind === 'ore' ? [b.x, b.z] : b, [tx, tz] = at(bx, bz);
  if (Math.hypot(tx - bx, tz - bz) < 0.6) return null;   // its own twin
  for (let i = 0; i < list.length; i++) {
    if (i === o.i) continue;
    const [ax, az] = o.kind === 'ore' ? [list[i].x, list[i].z] : list[i];
    if (Math.hypot(ax - tx, az - tz) < 0.6) return { kind: o.kind, i };
  }
  return null;
}
// whether an object stands at its own twin spot (a bridge: its ends swap places)
function selfTwin(S, o) {
  const Y = symOf(S); if (!Y || !LIST[o.kind]) return false;
  const it = S.m[LIST[o.kind]][o.i];
  if (o.kind === 'bridge') { const [a, b] = Y.pt(it.x0, it.z0), [c, d] = Y.pt(it.x1, it.z1); return Math.hypot(a - it.x1, b - it.z1) + Math.hypot(c - it.x0, d - it.z0) < 1; }
  const [x, z] = o.kind === 'ore' ? [it.x, it.z] : it, [tx, tz] = Y.pt(x, z);
  return Math.hypot(tx - x, tz - z) < 0.6;
}
// move an object (and its twin, to the twin spot) to (x, z)
export function moveTo(S, o, x, z, tw = twin(S, o)) {
  if (!ok(x, z)) return;
  const Y = symOf(S), E = S.T.EDGE - 4; x = clamp(x, -E, E); z = clamp(z, -E, E);
  const set = (q, x, z) => {
    const p = pos(S, q);
    if (p) { p.x = r2(x); p.z = r2(z); return; }
    const list = S.m[LIST[q.kind]], it = list[q.i];
    if (q.kind === 'bridge') {   // by its middle, keeping both ends on the map
      const H = S.T.HALF, cx = (it.x0 + it.x1) / 2, cz = (it.z0 + it.z1) / 2, hx = Math.abs(it.x1 - it.x0) / 2, hz = Math.abs(it.z1 - it.z0) / 2;
      const dx = clamp(x, -H + hx, H - hx) - cx, dz = clamp(z, -H + hz, H - hz) - cz;
      it.x0 = r2(it.x0 + dx); it.x1 = r2(it.x1 + dx); it.z0 = r2(it.z0 + dz); it.z1 = r2(it.z1 + dz);
    }
    else { it[0] = r2(x); it[1] = r2(z); }
  };
  // anything that is its own twin (a capture point, or an object on the centre or midline) stays where the symmetry
  // keeps it; a bridge by its middle
  if (Y && !tw && (o.kind === 'point' || selfTwin(S, o))) [x, z] = Y.fix(x, z);
  set(o, x, z);
  if (tw) {
    if (o.kind === 'bridge') {   // a bridge's twin is its ends' twins, whatever way round it was drawn
      const b = S.m.bridges[o.i], t = S.m.bridges[tw.i], [a0x, a0z] = Y.pt(b.x0, b.z0), [a1x, a1z] = Y.pt(b.x1, b.z1);
      const flip = Math.hypot(t.x0 - a0x, t.z0 - a0z) > Math.hypot(t.x0 - a1x, t.z0 - a1z);
      Object.assign(t, flip ? { x0: r2(a1x), z0: r2(a1z), x1: r2(a0x), z1: r2(a0z) } : { x0: r2(a0x), z0: r2(a0z), x1: r2(a1x), z1: r2(a1z) });
    } else set(tw, ...Y.pt(x, z));
  }
  syncTerrain(S); changed(S);
}
// level the ground under a base or capture point (and its twin)
export function levelUnder(S, o) {
  if (!S.levelPads || !['base', 'point', 'vs2base'].includes(o.kind)) return null;
  const p = pos(S, o), [r0, r1] = o.kind === 'point' ? [12, POINT_PAD] : [40, BASE_PAD];
  levelPad(S.T, p.x, p.z, r0, r1);
  const tw = twin(S, o), Y = symOf(S), h = S.T.hgt(p.x, p.z);
  if (tw) { const q = pos(S, tw); levelPad(S.T, q.x, q.z, r0, r1, h); }   // the twin pad at the same height
  else if (Y && o.kind === 'vs2base') { const [tx, tz] = Y.pt(p.x, p.z); levelPad(S.T, tx, tz, r0, r1, h); }   // a 1v2 base has no twin, but the ground stays symmetric
  return true;
}
export function remove(S, o) {
  if (!LIST[o.kind]) return false;   // bases, points and 1v2 spots can only be moved
  if (o.kind === 'ore' && S.m.ore.length <= 2) return false;
  const tw = twin(S, o), list = S.m[LIST[o.kind]];
  const gone = [o.i, tw ? tw.i : -1].sort((a, b) => b - a);
  for (const i of gone) if (i >= 0) list.splice(i, 1);
  syncTerrain(S); changed(S); return true;
}
// add an object at (x, z) (and its mirror)
export function place(S, kind, x, z, extra = {}) {
  const m = S.m, E = S.T.EDGE - 4, Y = symOf(S);
  if (!ok(x, z) || Math.abs(x) > E || Math.abs(z) > E) return false;
  const near = list => list.some(t => Math.hypot(t[0] - x, t[1] - z) < 1.5);
  // the object, and its twin if the twin spot is somewhere else (an angle a goes to its twin angle)
  // (one placed almost on its own twin spot goes exactly there: the centre, or the midline)
  const both = fn => { if (Y) { const [tx, tz] = Y.pt(x, z); if (Math.hypot(tx - x, tz - z) <= 2) { [x, z] = Y.fix(x, z); fn(x, z, a => a); return; } fn(x, z, a => a); fn(tx, tz, Y.ang); } else fn(x, z, a => a); };
  const lim = k => m[k].length >= ({ trees: 4000, rocks: 2000, bags: 200, bridges: 40, ore: 30 })[k] - 1;
  if ({ ore: 'ore', bags: 'bags', rocks: 'rocks', trees: 'trees', bridge: 'bridges' }[kind] && lim({ ore: 'ore', bags: 'bags', rocks: 'rocks', trees: 'trees', bridge: 'bridges' }[kind])) return false;   // the map format's limits
  if (kind === 'ore') both((x, z) => m.ore.push({ x: r2(x), z: r2(z) }));
  else if (kind === 'bags') {
    // face the nearer base, the way the arcs at capture points do
    const b = m.bases.reduce((a, c) => Math.hypot(c.x - x, c.z - z) < Math.hypot(a.x - x, a.z - z) ? c : a), face = Math.atan2(b.x - x, b.z - z);
    both((x, z, A) => m.bags.push([r2(x), r2(z), r2(wrap(A(face)))]));
  } else if (kind === 'rocks') { if (near(m.rocks)) return false; const s = r2(clamp(extra.s || 0.8 + Math.random() * 1.4, 0.3, 5)), r = r2(Math.random() * 6.28); both((x, z, A) => m.rocks.push([r2(x), r2(z), s, r2(wrap(A(r)))])); }
  else if (kind === 'trees') { if (near(m.trees) || near(m.rocks)) return false; const s = r2(0.8 + Math.random() * 0.7), r = r2(Math.random() * 6.28); both((x, z, A) => m.trees.push([r2(x), r2(z), s, r2(wrap(A(r)))])); }
  else if (kind === 'bridge') {
    const { x0, z0, x1, z1 } = extra, H = S.T.HALF; if (!ok(x0, z0, x1, z1) || [x0, z0, x1, z1].some(v => Math.abs(v) > H)) return false;
    const L = Math.hypot(x1 - x0, z1 - z0), b = { x0: r2(x0), z0: r2(z0), x1: r2(x1), z1: r2(z1), w: clamp(extra.w || 4.5, 2, 10) };
    if (L < 8 || L > 200) return false;
    m.bridges.push(b);
    if (Y) { const [a0x, a0z] = Y.pt(b.x0, b.z0), [a1x, a1z] = Y.pt(b.x1, b.z1), mb = { x0: r2(a0x), z0: r2(a0z), x1: r2(a1x), z1: r2(a1z), w: b.w };
      if (Math.min(Math.hypot(mb.x0 - b.x0, mb.z0 - b.z0) + Math.hypot(mb.x1 - b.x1, mb.z1 - b.z1), Math.hypot(mb.x0 - b.x1, mb.z0 - b.z1) + Math.hypot(mb.x1 - b.x0, mb.z1 - b.z0)) > 1 && m.bridges.length < 40) m.bridges.push(mb); }
  } else return false;
  syncTerrain(S); changed(S); return true;
}
// plant trees in a brush: a few each step, spaced out
export function plant(S, bx, bz, R) {
  if (!ok(bx, bz, R)) return 0;
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R, x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d;
    if (S.m.trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 4.5) || S.T.terrainBlocked(x, z) || (S.T.level !== null && S.T.wetAt(x, z) && S.T.hgt(x, z) < S.T.level + 0.5)) continue;
    if (place(S, 'trees', x, z)) n++;
  }
  return n;
}
export function eraseScenery(S, bx, bz, R) {
  if (!ok(bx, bz, R)) return false;
  const Y = symOf(S), [tx, tz] = Y ? Y.pt(bx, bz) : [bx, bz];
  const keep = t => Math.hypot(t[0] - bx, t[1] - bz) > R && !(Y && Math.hypot(t[0] - tx, t[1] - tz) <= R);
  const a = S.m.trees.length + S.m.rocks.length;
  S.m.trees = S.m.trees.filter(keep); S.m.rocks = S.m.rocks.filter(keep);
  if (S.m.trees.length + S.m.rocks.length === a) return false;
  changed(S); return true;
}
// turn a sandbag arc (and its twin) by da
export function turn(S, o, da) {
  if (o.kind !== 'bags' || !ok(da)) return false;
  const tw = twin(S, o), b = S.m.bags[o.i];
  b[2] = r2(wrap(b[2] + da));
  if (tw) S.m.bags[tw.i][2] = r2(wrap(symOf(S).ang(b[2])));
  changed(S); return true;
}
// switch symmetry: 'rotate', 'mirror' or 'off'. A capture point with no twin moves to where the symmetry keeps it
export function setSymmetry(S, mode) {
  S.sym = SYMS[mode] ? mode : 'off';
  const Y = symOf(S); if (!Y) return;
  let moved = false;
  S.m.points.forEach((p, i) => { if (!twin(S, { kind: 'point', i })) { const [x, z] = Y.fix(p.x, p.z); if (Math.hypot(x - p.x, z - p.z) > 0.01) { p.x = r2(x); p.z = r2(z); moved = true; } } });
  if (moved) { syncTerrain(S); changed(S); }
}
export const toggleMirror = (S, on) => setSymmetry(S, on ? 'rotate' : 'off');
/* ---------- checks ---------- */
// the game's clearance map (world.js, ADR 0024/0049) on the map being edited: for each 2 m cell, how far it is to
// impassable ground, the edge, or the nearest tree, rock or sandbag. A unit fits where clearance is at least its size:
// soldiers 0.6 m, vehicles 2.75 m (harvesters, the widest), so a vehicle needs a gap about 5.5 m wide
export const FIT = { inf: 0.6, veh: 2.75 };
export function clearance(S) {
  const T = S.T, m = S.m, N = T.CNN, H = T.HALF, E = T.EDGE, INF = 1e6, D = Math.SQRT2, C = new Float32Array(N * N), seed = new Float32Array(N * N).fill(INF);
  const cx = i => i * 2 - H + 1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = cx(i), z = cx(j); C[j * N + i] = Math.abs(x) > E || Math.abs(z) > E || T.terrainBlocked(x, z) ? 0 : INF; }
  const obs = [...m.trees.map(t => [t[0], t[1], 0.9 * t[2]]), ...m.rocks.map(t => [t[0], t[1], 0.95 * t[2]])];
  const arc = (ax, az, face) => { for (let k = -2; k <= 2; k += 2) { const a = face + k * 0.32; obs.push([ax + Math.sin(a) * 4.5 - Math.sin(face) * 4.5, az + Math.cos(a) * 4.5 - Math.cos(face) * 4.5, 0.75]); } };
  m.points.forEach(p => { arc(p.x, p.z - 7, Math.PI); arc(p.x, p.z + 7, 0); }); m.bags.forEach(b => arc(b[0], b[1], b[2]));
  for (const [ox, oz, r] of obs) {
    const reach = r + 3, i0 = Math.max(0, Math.floor((ox - reach + H) / 2)), i1 = Math.min(N - 1, Math.floor((ox + reach + H) / 2)), j0 = Math.max(0, Math.floor((oz - reach + H) / 2)), j1 = Math.min(N - 1, Math.floor((oz + reach + H) / 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = Math.hypot(cx(i) - ox, cx(j) - oz) - r; if (v < seed[j * N + i]) seed[j * N + i] = v; }
  }
  for (let k = 0; k < N * N; k++) if (seed[k] < INF && C[k]) C[k] = seed[k] <= 0 ? 0 : (seed[k] + 1) / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; let v = C[k]; if (!v) continue; if (i > 0) v = Math.min(v, C[k - 1] + 1); if (j > 0) { v = Math.min(v, C[k - N] + 1); if (i > 0) v = Math.min(v, C[k - N - 1] + D); if (i < N - 1) v = Math.min(v, C[k - N + 1] + D); } C[k] = v; }
  for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const k = j * N + i; let v = C[k]; if (!v) continue; if (i < N - 1) v = Math.min(v, C[k + 1] + 1); if (j < N - 1) { v = Math.min(v, C[k + N] + 1); if (i < N - 1) v = Math.min(v, C[k + N + 1] + D); if (i > 0) v = Math.min(v, C[k + N - 1] + D); } C[k] = v; }
  for (let k = 0; k < N * N; k++) if (C[k]) C[k] = C[k] * 2 - 1;
  return C;
}
// the cells a unit of clearance `fit` can reach from (x, z) (from the nearest cell it fits in, within 12 m)
function reach(S, C, fit, x, z) {
  const N = S.T.CNN, H = S.T.HALF, seen = new Uint8Array(N * N), q = new Int32Array(N * N);
  let best = -1, bd = 1e9;
  for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const i = Math.floor((x + H) / 2) + di, j = Math.floor((z + H) / 2) + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue; const k = j * N + i; if (C[k] >= fit && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = k; } }
  if (best < 0) return seen;
  let h = 0, t = 0; seen[best] = 1; q[t++] = best;
  while (h < t) {
    const k = q[h++], i = k % N, j = (k / N) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const kk = jj * N + ii; if (!seen[kk] && C[kk] >= fit) { seen[kk] = 1; q[t++] = kk; } }   // 4-connected, like the game's regions
  }
  return seen;
}
// what would stop the map working, and what might make it play badly
export function validate(S) {
  const m = mapOf(S), T = S.T, errors = [], warnings = [];
  const fmt = checkMap(m); if (fmt) errors.push(fmt);
  const label = { base: i => `Base ${i + 1}`, point: i => `Point ${m.points[i].n}`, ore: i => `Ore field ${i + 1}` };
  const spots = [...m.bases.map((b, i) => ['base', i, b]), ...m.points.map((p, i) => ['point', i, p]), ...m.ore.map((o, i) => ['ore', i, o])];
  for (const [k, i, p] of spots) if (T.terrainBlocked(p.x, p.z)) errors.push(`${label[k](i)} is on deep water or a cliff`);
  // reach, as the game's pathfinding sees it: soldiers and vehicles from each base
  const C = S.clr = clearance(S), N = T.CNN, H = T.HALF;
  const at = (seen, x, z, r) => { for (let d = 0; d <= r; d += 2) for (let a = 0; a < 6.28; a += d ? 0.4 : 7) { const i = Math.floor((x + Math.cos(a) * d + H) / 2), j = Math.floor((z + Math.sin(a) * d + H) / 2); if (i >= 0 && j >= 0 && i < N && j < N && seen[j * N + i]) return true; } return false; };
  const inf = m.bases.map(b => reach(S, C, FIT.inf, b.x, b.z)), veh = m.bases.map(b => reach(S, C, FIT.veh, b.x, b.z));
  if (!at(inf[0], m.bases[1].x, m.bases[1].z, 12)) errors.push('Soldiers can\'t get from Base 1 to Base 2');
  else if (!at(veh[0], m.bases[1].x, m.bases[1].z, 12)) errors.push('Vehicles can\'t get from Base 1 to Base 2: somewhere on every route, a gap is narrower than about 5.5 m');
  m.points.forEach((p, i) => { if (!at(inf[0], p.x, p.z, 9) || !at(inf[1], p.x, p.z, 9)) errors.push(`${label.point(i)} can't be reached by soldiers from both bases`); else if (!at(veh[0], p.x, p.z, 9) || !at(veh[1], p.x, p.z, 9)) warnings.push(`${label.point(i)} can't be reached by vehicles from both bases`); });
  m.ore.forEach((o, i) => { if (!veh.some(s => at(s, o.x, o.z, 10))) warnings.push(`${label.ore(i)} can't be reached by harvesters`); });
  m.bases.forEach((b, i) => { if (!m.ore.some(o => Math.hypot(o.x - b.x, o.z - b.z) < 90 && at(veh[i], o.x, o.z, 10))) warnings.push(`${label.base(i)} has no ore field its harvesters can reach within 90 m`); });
  // 1v2's enemy bases (the map's own spots, or the defaults)
  (m.vs2 || VS2_DEFAULT).bases.forEach((b, i) => { if (T.terrainBlocked(b.x, b.z) || !at(veh[0], b.x, b.z, 30)) warnings.push(`1v2 base ${i + 1} is on blocked ground or out of vehicles' reach: move it with the Select tool, or 1v2 won't play well here`); });
  // play
  const lumpy = b => { let lo = Infinity, hi = -Infinity; for (let a = 0; a < 6.28; a += 0.3) for (const d of [0, 10, 20, 30]) { const x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (Math.abs(x) > T.EDGE - 10 || Math.abs(z) > T.EDGE - 10) continue; const y = T.hgt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };   // the build area inside the edge
  m.bases.forEach((b, i) => { const d = lumpy(b); if (d > 3) warnings.push(`${label.base(i)}'s ground rises ${d.toFixed(0)} m: buildings need level ground`); });
  if (Math.hypot(m.bases[0].x - m.bases[1].x, m.bases[0].z - m.bases[1].z) < 160) warnings.push('The bases are less than 160 m apart');
  m.points.forEach((p, i) => { for (const b of m.bases) if (Math.hypot(p.x - b.x, p.z - b.z) < 70) { warnings.push(`${label.point(i)} is inside a base`); break; } });
  m.ore.forEach((o, i) => { for (const b of m.bases) if (Math.hypot(o.x - b.x, o.z - b.z) < 30) { warnings.push(`${label.ore(i)} is too close to a base's buildings`); break; } });
  if (detectSymmetry(S) === 'off') warnings.push('The map isn\'t symmetric, so one side may have better ground');
  return { errors, warnings };
}
// whether the whole map follows a symmetry (heights within 5 cm; every base, point, ore field, tree, rock and sandbag arc
// with a twin at its twin spot), and which one it follows, if any
export function isMirrored(S, mode = S.sym === 'off' ? 'rotate' : S.sym) {
  const Y = SYMS[mode]; if (!Y) return false;
  const { G, N1 } = S.T, n = N1 - 1;
  const W = S.T.WET, C = S.T.CLIFF, CN = S.T.CNN;
  for (let j = 0; j < N1; j++) for (let i = 0; i < N1; i++) { const [a, b] = Y.vtx(i, j, n); if (Math.abs(G[j * N1 + i] - G[b * N1 + a]) > 0.05 || W[j * N1 + i] !== W[b * N1 + a]) return false; }
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { const [a, b] = Y.vtx(i, j, CN - 1); if (C[j * CN + i] !== C[b * CN + a]) return false; }   // water and cliffs too
  const pairs = (list, xy) => list.every(a => { const [tx, tz] = Y.pt(...xy(a)); return list.some(b => Math.hypot(xy(b)[0] - tx, xy(b)[1] - tz) < 0.6); });
  const m = S.m, p = o => [o.x, o.z], t = o => [o[0], o[1]];
  return pairs(m.bases, p) && pairs(m.points, p) && pairs(m.ore, p) && pairs(m.trees, t) && pairs(m.rocks, t) && pairs(m.bags, t);
}
export const detectSymmetry = S => isMirrored(S, 'rotate') ? 'rotate' : isMirrored(S, 'mirror') ? 'mirror' : 'off';
