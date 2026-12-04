// Terrain, scenery, ore fields, capture points, ray queries and the navigation grid.
import { THREE, scene, flat, TAU, clamp, lerp, smooth } from './engine.js';
import { MAP, ECON, TEAM } from './config.js';

export const SIZE = MAP.size, HALF = SIZE / 2, SEG = MAP.seg, CELL = SIZE / SEG, N1 = SEG + 1, EDGE = HALF - 24;

let seed = 20261203;
export const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- heightfield ---------- */
const raw = (x, z) => Math.sin(x * 0.029) * 3.2 + Math.cos(z * 0.025) * 3 + Math.sin((x + z) * 0.05) * 1.6 + Math.cos((x - z * 0.7) * 0.11) * 0.7 + Math.sin(x * 0.012 + 1.7) * Math.cos(z * 0.01 - 0.6) * 7;
const FLAT = [
  ...MAP.bases.map(b => ({ x: b.x, z: b.z, r: 72 })),
  ...MAP.points.map(p => ({ x: p.x, z: p.z, r: 24 })),
].map(f => ({ ...f, h: raw(f.x, f.z) }));
export function hgt(x, z) {
  let h = raw(x, z);
  for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) h = lerp(f.h, h, smooth(clamp((d - f.r * 0.55) / (f.r * 0.45), 0, 1))); }
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > HALF - 30) h += (e - (HALF - 30)) * 0.8;
  return h;
}
const G = new Float32Array(N1 * N1);
for (let iz = 0; iz < N1; iz++) for (let ix = 0; ix < N1; ix++) G[iz * N1 + ix] = hgt(ix * CELL - HALF, iz * CELL - HALF);
// exact height on the rendered triangles
export function groundY(x, z) {
  const fx = clamp((x + HALF) / CELL, 0, SEG - 1e-4), fz = clamp((z + HALF) / CELL, 0, SEG - 1e-4), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
  const ha = G[iz * N1 + ix], hb = G[(iz + 1) * N1 + ix], hd = G[iz * N1 + ix + 1], hc = G[(iz + 1) * N1 + ix + 1];
  return u + v <= 1 ? ha + (hd - ha) * u + (hb - ha) * v : hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
}
const cGrass = new THREE.Color(0x6f8045), cDry = new THREE.Color(0x98914f), cHigh = new THREE.Color(0xbc9c69), cDirt = new THREE.Color(0xa7875a), cOre = new THREE.Color(0x8a6a3a);
export function groundColor(x, z, h, out) {
  const n = Math.sin(x * 0.3) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.07 + z * 0.05) * 0.5;
  out.copy(cGrass).lerp(cDry, clamp((h + 5) / 14 + n * 0.22, 0, 1));
  if (h > 7) out.lerp(cHigh, clamp((h - 7) / 7, 0, 1));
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
export function addObs(x, z, r, top, ref) {
  const o = { x, z, r, top, ref, tall: top - groundY(x, z) > 1.6 };
  OBS.push(o);
  const k = okey(Math.floor(x / OC), Math.floor(z / OC));
  if (!OG.has(k)) OG.set(k, []);
  OG.get(k).push(o);
  navMark(o, 1);
  return o;
}
export function removeObs(o) {
  const i = OBS.indexOf(o); if (i >= 0) OBS.splice(i, 1);
  const l = OG.get(okey(Math.floor(o.x / OC), Math.floor(o.z / OC)));
  if (l) { const j = l.indexOf(o); if (j >= 0) l.splice(j, 1); }
  navMark(o, -1);
}
export function eachObs(x, z, fn) {
  const i0 = Math.floor(x / OC), j0 = Math.floor(z / OC);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = OG.get(okey(i, j)); if (l) for (const o of l) fn(o); }
}

/* ---------- navigation grid + A* ---------- */
export const NC = 4, NN = Math.round(SIZE / NC);
const NAV = new Int16Array(NN * NN);
const nIdx = (x, z) => { const i = Math.floor((x + HALF) / NC), j = Math.floor((z + HALF) / NC); return i < 0 || j < 0 || i >= NN || j >= NN ? -1 : j * NN + i; };
const cellX = i => (i % NN) * NC - HALF + NC / 2, cellZ = i => Math.floor(i / NN) * NC - HALF + NC / 2;
for (let j = 0; j < NN; j++) for (let i = 0; i < NN; i++) { const x = i * NC - HALF + 2, z = j * NC - HALF + 2; if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) NAV[j * NN + i] = 1000; }
function navMark(o, d) {
  const rr = o.r + 1.2, i0 = Math.floor((o.x - rr + HALF) / NC), i1 = Math.floor((o.x + rr + HALF) / NC), j0 = Math.floor((o.z - rr + HALF) / NC), j1 = Math.floor((o.z + rr + HALF) / NC);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (i < 0 || j < 0 || i >= NN || j >= NN) continue;
    const cx = i * NC - HALF + 2, cz = j * NC - HALF + 2;
    if (Math.hypot(cx - o.x, cz - o.z) < rr) NAV[j * NN + i] += d;
  }
}
const free = i => i >= 0 && NAV[i] <= 0;
function nearestFree(i) {
  if (free(i)) return i;
  const ci = i % NN, cj = Math.floor(i / NN);
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= NN || jj >= NN) continue;
    const k = jj * NN + ii; if (free(k)) return k;
  }
  return -1;
}
export function walkable(x, z) { return free(nIdx(x, z)); }
function lineFree(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.5);
  for (let k = 1; k < n; k++) { const t = k / n; if (!free(nIdx(ax + (bx - ax) * t, az + (bz - az) * t))) return false; }
  return true;
}
const gS = new Float32Array(NN * NN), from = new Int32Array(NN * NN), stamp = new Int32Array(NN * NN), closed = new Int32Array(NN * NN);
let run = 0;
// returns array of {x,z} waypoints (excluding start), or null
export function findPath(sx, sz, tx, tz) {
  let s = nearestFree(nIdx(sx, sz)), t = nearestFree(nIdx(tx, tz));
  if (s < 0 || t < 0) return null;
  const targetFree = free(nIdx(tx, tz));
  if (lineFree(sx, sz, tx, tz) && targetFree) return [{ x: tx, z: tz }];
  run++;
  const heap = [], tcx = t % NN, tcz = Math.floor(t / NN);
  const H = i => { const dx = Math.abs(i % NN - tcx), dz = Math.abs(Math.floor(i / NN) - tcz); return (dx + dz + (1.414 - 2) * Math.min(dx, dz)); };
  const push = (i, f) => { heap.push([f, i]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  stamp[s] = run; gS[s] = 0; from[s] = -1; push(H(s), s);
  let found = false, iter = 0;
  while (heap.length && iter++ < 14000) {
    const [, cur] = pop();
    if (closed[cur] === run) continue;
    closed[cur] = run;
    if (cur === t) { found = true; break; }
    const ci = cur % NN, cj = Math.floor(cur / NN);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= NN || jj >= NN) continue;
      const n = jj * NN + ii; if (!free(n) || closed[n] === run) continue;
      if (di && dj && (!free(cj * NN + ii) || !free(jj * NN + ci))) continue;
      const g = gS[cur] + (di && dj ? 1.414 : 1);
      if (stamp[n] !== run || g < gS[n]) { stamp[n] = run; gS[n] = g; from[n] = cur; push(g + H(n), n); }
    }
  }
  if (!found) return null;
  const cells = []; for (let c = t; c !== -1 && c !== s; c = from[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map(c => ({ x: cellX(c), z: cellZ(c) }));
  if (targetFree) pts[pts.length - 1] = { x: tx, z: tz }; else if (!pts.length) pts.push({ x: cellX(t), z: cellZ(t) });
  // string-pull
  const out = []; let ax = sx, az = sz, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = pts.length - 1; m > k; m--) if (lineFree(ax, az, pts[m].x, pts[m].z)) { far = m; break; }
    out.push(pts[far]); ax = pts[far].x; az = pts[far].z; k = far + 1;
  }
  return out;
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

  // trees & rocks (seeded, so every match has the same map)
  const rocks = [];
  for (let k = 0; k < 34; k++) {
    const cx = rnd() * SIZE * 0.86 - SIZE * 0.43, cz = rnd() * SIZE * 0.86 - SIZE * 0.43, n = 3 + rnd() * 9 | 0;
    for (let m = 0; m < n; m++) { const a = rnd() * TAU, d = rnd() * 16, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (clearSpot(x, z, 4)) { const s = 0.8 + rnd() * 0.7; trees.push({ x, z, s, r: rnd() * TAU }); addObs(x, z, 0.9 * s, groundY(x, z) + 6.6 * s); } }
  }
  for (let k = 0; k < 70; k++) { const x = rnd() * SIZE * 0.88 - SIZE * 0.44, z = rnd() * SIZE * 0.88 - SIZE * 0.44; if (clearSpot(x, z, 2)) { const s = 0.7 + rnd() * 1.5; rocks.push({ x, z, s, r: rnd() * TAU }); addObs(x, z, s * 0.95, groundY(x, z) + s * 1.05); } }
  POINTS.forEach((p, i) => { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4 + i, d = 13.5 + rnd() * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = 1.5 + rnd() * 0.6; rocks.push({ x, z, s, r: rnd() * TAU }); addObs(x, z, s * 0.95, groundY(x, z) + s * 1.05); } });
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
