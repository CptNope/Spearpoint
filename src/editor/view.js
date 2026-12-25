// Map editor: drawing the map being edited (ADR 0051). The ground, water and bridges are the game's own meshes
// (terrain.js); bases, points, ore, cover and scenery are drawn here as the game draws them, plus markers and labels.
import { THREE, scene, flat, TAU, clamp } from '../engine.js';
import { terrainMesh, refreshTerrain, outerMesh, refreshOuter, waterMesh, refreshWater } from '../terrain.js';
import { bridgesMesh } from '../bridges.js';
import { TEAM } from '../config.js';
import { vs2Default } from '../mapdata.js';
import { sceneryLooks, readGLB, teamMat, SCENERY } from '../glb.js';
import { pickAt, lowest } from '../scenery.js';
import { capturePoint } from '../flags.js';

const V = {};
export function makeView(S) {
  V.S = S;
  if (V.terrain) { scene.remove(V.terrain); V.terrain.geometry.dispose(); }
  if (V.water) { scene.remove(V.water); V.water.geometry.dispose(); }
  V.terrain = terrainMesh(S.T); scene.add(V.terrain);
  V.water = waterMesh(S.T); scene.add(V.water);
  if (V.outer) { scene.remove(V.outer); V.outer.geometry.dispose(); }
  V.outer = outerMesh(S.T); scene.add(V.outer);
  if (!V.edge) {
    // the playable edge: units can't go past it
    const E = S.T.EDGE, pts = [[-E, -E], [E, -E], [E, E], [-E, E], [-E, -E]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    V.edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 4, gapSize: 3, transparent: true, opacity: 0.5 }));
    V.edge.computeLineDistances(); scene.add(V.edge);
    V.rings = [ring(0xffffff, 0.9), ring(0xffffff, 0.45)]; V.sel = ring(0xffd166, 1); V.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd166 })); scene.add(V.line);
  }
  refreshBridges(); refreshObjects(); refreshEdge();
}
function ring(color, opacity) {
  const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 65 }, () => new THREE.Vector3()));
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false })); l.renderOrder = 5; l.visible = false; scene.add(l); return l;
}
// a circle lying on the ground
function setRing(l, x, z, r, on = true) {
  l.visible = on; if (!on) return;
  const p = l.geometry.attributes.position;
  for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; p.setXYZ(i, px, V.S.T.groundY(px, pz) + 0.25, pz); }
  p.needsUpdate = true; l.geometry.computeBoundingSphere();
}
export function showBrush(x, z, r, on, twin) { setRing(V.rings[0], x, z, r, on); if (twin) setRing(V.rings[1], twin[0], twin[1], r, on); else V.rings[1].visible = false; }   // the twin ring, under symmetry
export function showSelection(o) { if (o) setRing(V.sel, o.x, o.z, o.r + 1.5); else V.sel.visible = false; }
export function showLine(a, b) {
  if (!a) { V.line.visible = false; return; }
  V.line.visible = true; V.line.geometry.setFromPoints([new THREE.Vector3(a.x, V.S.T.groundY(a.x, a.z) + 1.5, a.z), new THREE.Vector3(b.x, V.S.T.groundY(b.x, b.z) + 1.5, b.z)]);
}
function refreshEdge() { const p = V.edge.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, V.S.T.groundY(p.getX(i), p.getZ(i)) + 0.4); p.needsUpdate = true; }

// where units can't go (edit.js clearance): red where nothing passes, amber where soldiers fit but vehicles don't. It
// shares the ground's geometry, so it follows every brush stroke
export function showBlocked(C, fit, on) {
  const T = V.S.T, N = T.CNN;
  if (!V.block) {
    V.blockTex = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N, THREE.RGBAFormat); V.blockTex.magFilter = THREE.NearestFilter;
    V.block = new THREE.Mesh(V.terrain.geometry, new THREE.MeshBasicMaterial({ map: V.blockTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    V.block.renderOrder = 2; scene.add(V.block);
  }
  V.block.geometry = V.terrain.geometry; V.block.visible = on; if (!on || !C) return;
  const d = V.blockTex.image.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = C[j * N + i], o = ((N - 1 - j) * N + i) * 4;
    if (c < fit.inf) { d[o] = 220; d[o + 1] = 50; d[o + 2] = 40; d[o + 3] = 120; } else if (c < fit.veh) { d[o] = 255; d[o + 1] = 170; d[o + 2] = 40; d[o + 3] = 150; } else d[o + 3] = 0;
  }
  V.blockTex.needsUpdate = true;
}
export function refreshGround(span) {
  const T = V.S.T;
  if (span) refreshTerrain(T, V.terrain, span[0], span[1], span[2], span[3]); else refreshTerrain(T, V.terrain);
  if (!span || span[0] <= 1 || span[1] <= 1 || span[2] >= T.SEG - 1 || span[3] >= T.SEG - 1) refreshOuter(T, V.outer);   // an edit at the map's edge
}
export function refreshWaterMesh() { refreshWater(V.S.T, V.water); }
export function refreshBridges() {
  if (V.bridges) { scene.remove(V.bridges); V.bridges.geometry.dispose(); V.bridges = null; }
  V.S.T.resetDecks();
  V.bridges = bridgesMesh(V.S.T); if (V.bridges) scene.add(V.bridges);
}
export function refreshAll() { refreshGround(); refreshWaterMesh(); refreshBridges(); refreshObjects(); refreshEdge(); }

/* ---------- objects ---------- */
const dummy = new THREE.Object3D();
function inst(group, geo, mat, list, fn, shadow = true) {
  if (!list.length) return;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((t, i) => { fn(t); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; group.add(m);
}
// the game's detailed models (ADR 0060, 0061), once they've loaded: until then, and if one can't be, plain shapes stand in
const looks = {}; let hq = null;
const plain = new URLSearchParams(location.search).get('art') === '0';
export const artReady = plain ? Promise.resolve() : Promise.allSettled([...Object.keys(SCENERY).map(async k => { looks[k] = await sceneryLooks(k); }),
  readGLB(new URL('../../assets/models/hq.glb', import.meta.url)).then(({ parts, map, paint }) => { hq = { geo: parts.hq, mats: TEAM.map((_, t) => teamMat(map, paint, t)) }; })])
  .then(r => { r.forEach(x => { if (x.status === 'rejected') console.warn('Plain shapes stay in the editor:', x.reason && x.reason.message); }); if (V.S) refreshObjects(); });
// like the game, each one's variety comes from where it stands, and the lighter copies are drawn from far away
// (a map can hold thousands of trees, and here they're all drawn: past MANY only the lighter copies are)
const CLOSE = 110, MANY = 800;
function dressed(group, kind, list, at, fn) {
  const L = looks[kind], many = list.length > MANY; if (!L) return false;
  L.forEach((l, k) => { const mine = list.filter(t => Math.floor(pickAt(...at(t)) * L.length) === k); for (const [geo, near] of many ? [[l.far, false]] : [[l.near, true], [l.far, false]]) { inst(group, geo, l.mat, mine, fn); if (mine.length && !many) { const m = group.children[group.children.length - 1]; m.userData.near = near; m.visible = near === cam.dist < CLOSE; } } });
  return true;
}
const texCache = new Map();
function label(txt, bg) {
  const k = txt + bg; if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.font = 'bold 44px system-ui, sans-serif'; const w = Math.min(248, g.measureText(txt).width + 36);
  g.fillStyle = bg; g.beginPath(); g.roundRect((256 - w) / 2, 14, w, 68, 34); g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(k, t); return t;
}
function sprite(group, txt, bg, x, y, z, s = 1) {
  // a constant size on screen, however far the camera is
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(txt, bg), fog: false, depthTest: false, depthWrite: false, sizeAttenuation: false }));
  sp.scale.set(0.085 * s, 0.032 * s, 1); sp.position.set(x, y, z); sp.renderOrder = 6; group.add(sp);
}
const geos = {};
const G0 = () => geos.trunk || Object.assign(geos, {
  trunk: new THREE.CylinderGeometry(0.22, 0.32, 1.8, 5).translate(0, 0.9, 0), cone1: new THREE.ConeGeometry(1.9, 4.2, 7).translate(0, 3.5, 0), cone2: new THREE.ConeGeometry(1.35, 3.1, 7).translate(0, 5.3, 0),
  rock: new THREE.DodecahedronGeometry(1, 0), bag: new THREE.BoxGeometry(0.95, 0.36, 0.5).translate(0, 0.18, 0), crystal: new THREE.OctahedronGeometry(1, 0).scale(0.6, 1.4, 0.6),
  pad: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
  hq: new THREE.BoxGeometry(9, 4, 9).translate(0, 2, 0),
}).trunk;
const crystalMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, emissive: 0x6a4200, emissiveIntensity: 0.5, flatShading: true, roughness: 0.4, metalness: 0.1 });
// arcs of sandbags, as the game lays them (world.js)
function arc(cx, cz, face, out) {
  for (let k = -2; k <= 2; k++) {
    const a = face + k * 0.32, x = cx + Math.sin(a) * 4.5 - Math.sin(face) * 4.5, z = cz + Math.cos(a) * 4.5 - Math.cos(face) * 4.5;
    for (let h = 0; h < 2; h++) out.push({ x, z, y: h * 0.34, r: a + (h ? 0.25 : 0) });
  }
}
export function refreshObjects() {
  const S = V.S, m = S.m, T = S.T, gy = T.groundY;
  if (V.objs) { scene.remove(V.objs); V.objs.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); if (o.material && o.material.isSpriteMaterial) o.material.dispose(); }); }
  const g = V.objs = new THREE.Group(); scene.add(g); G0();
  // scenery and cover
  const placeT = t => { dummy.position.set(t[0], gy(t[0], t[1]) - 0.1, t[1]); dummy.rotation.set(0, t[3], 0); dummy.scale.setScalar(t[2]); };
  if (!dressed(g, 'tree', m.trees, t => [t[0], t[1]], placeT)) { inst(g, geos.trunk, flat(0x5b4330), m.trees, placeT); inst(g, geos.cone1, flat(0x4b5f35), m.trees, placeT); inst(g, geos.cone2, flat(0x5c7242), m.trees, placeT); }
  if (!dressed(g, 'rock', m.rocks, t => [t[0], t[1]], t => { dummy.position.set(t[0], lowest(gy, t[0], t[1], t[2] * 0.8) - t[2] * 0.2, t[1]); dummy.rotation.set(0, t[3] * 2, 0); dummy.scale.setScalar(t[2]); }))
    inst(g, geos.rock, flat(0x8e8473), m.rocks, t => { dummy.position.set(t[0], gy(t[0], t[1]) + t[2] * 0.25, t[1]); dummy.rotation.set(t[3], t[3] * 2, 0); dummy.scale.set(t[2] * 1.2, t[2] * 0.8, t[2]); });
  const bags = []; m.points.forEach(p => { arc(p.x, p.z - 7, Math.PI, bags); arc(p.x, p.z + 7, 0, bags); }); m.bags.forEach(b => arc(b[0], b[1], b[2], bags));
  const placeB = t => { dummy.position.set(t.x, gy(t.x, t.z) + t.y, t.z); dummy.rotation.set(0, t.r, 0); dummy.scale.setScalar(1); };
  if (!dressed(g, 'bag', bags, t => [t.x, t.z], placeB)) inst(g, geos.bag, flat(0x9c8a62), bags, placeB);
  // ore: a cluster of crystals, the same scatter every time for a field at that spot
  const cr = [];
  const ore = (o, tag) => { let s = Math.abs(Math.floor(o.x * 73 + o.z * 191)) + 1; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 24; k++) { const a = rn() * TAU, d = Math.sqrt(rn()) * 10; cr.push({ x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d, s: 0.5 + rn() * 0.9, r: rn() * TAU }); } if (tag) sprite(g, tag, 'rgba(110,80,20,.85)', o.x, gy(o.x, o.z) + 6, o.z, 0.7); };
  m.ore.forEach(o => ore(o)); const v2 = m.vs2 || vs2Default(m.size); v2.ore.forEach(o => ore(o, '1v2 ore'));
  if (!dressed(g, 'ore', cr, c => [c.x, c.z], c => { dummy.position.set(c.x, gy(c.x, c.z) + 0.05 * c.s, c.z); dummy.rotation.set(0.2, c.r, 0.1); dummy.scale.setScalar(c.s * 0.85); }))
    inst(g, geos.crystal, crystalMat, cr, c => { dummy.position.set(c.x, gy(c.x, c.z) + 0.3 * c.s, c.z); dummy.rotation.set(0.2, c.r, 0.1); dummy.scale.setScalar(c.s); }, false);
  // bases: the team's colour on a pad the size of the base, with a stand-in headquarters
  const base = (b, team, txt, alpha) => {
    const col = TEAM[team].color;
    const y = gy(b.x, b.z), pad = new THREE.Mesh(geos.pad, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: alpha, depthWrite: false }));
    pad.scale.setScalar(36); pad.position.set(b.x, y + 0.12, b.z); g.add(pad);
    const h = hq ? new THREE.Mesh(hq.geo, hq.mats[team]) : new THREE.Mesh(geos.hq, flat(col)); h.position.set(b.x, y, b.z); h.rotation.y = team ? Math.PI : 0; h.castShadow = h.receiveShadow = true; g.add(h);
    sprite(g, txt, '#' + new THREE.Color(col).getHexString(), b.x, y + 11, b.z);
  };
  m.bases.forEach((b, i) => base(b, i, `Base ${i + 1}`, 0.16));
  v2.bases.forEach((b, i) => base(b, 2, `1v2 base ${i + 1}`, 0.08));
  // capture points
  m.points.forEach(p => {
    const y = gy(p.x, p.z), c = capturePoint(p.x, p.z, gy); c.flag.position.y = y + 7.3; c.disc.userData.own = c.ring.userData.own = c.pole.userData.own = true; g.add(c.disc, c.ring, c.pole, c.flag);
    sprite(g, p.n, 'rgba(12,16,20,.85)', p.x, y + 10.5, p.z, 0.8);
  });
}

/* ---------- camera ---------- */
export const cam = { x: 0, z: 0, dist: 330, yaw: 0, pitch: 1.05 };
export function placeCamera(camera, sun, SUN) {
  const T = V.S.T, y = clamp(T.groundY(cam.x, cam.z), -10, 40);
  camera.position.set(cam.x - Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, y + Math.sin(cam.pitch) * cam.dist, cam.z - Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  camera.lookAt(cam.x, y, cam.z);
  if (V.objs) for (const o of V.objs.children) if (o.userData.near !== undefined) o.visible = o.userData.near === cam.dist < CLOSE;
  sun.target.position.set(cam.x, y, cam.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 260);
}
// the ground point under a screen position, by stepping along the ray (bridges count as ground)
const ray = new THREE.Raycaster();
export function groundAt(camera, nx, ny) {
  ray.setFromCamera({ x: nx, y: ny }, camera);
  const o = ray.ray.origin, d = ray.ray.direction, T = V.S.T;
  let prev = 0;
  for (let t = 1; t < 1400; t += Math.max(0.5, t * 0.01)) {
    const x = o.x + d.x * t, z = o.z + d.z * t;
    if (o.y + d.y * t < T.groundY(x, z)) {
      let a = prev, b = t; for (let i = 0; i < 14; i++) { const mid = (a + b) / 2; if (o.y + d.y * mid < T.groundY(o.x + d.x * mid, o.z + d.z * mid)) b = mid; else a = mid; }
      const x2 = o.x + d.x * b, z2 = o.z + d.z * b;
      return Math.abs(x2) <= T.HALF && Math.abs(z2) <= T.HALF ? { x: x2, z: z2, y: T.groundY(x2, z2) } : null;
    }
    prev = t;
  }
  return null;
}

/* ---------- precise editing (ADR 0054) ---------- */
// a ring under every selected object (the first is the gold one)
const selRings = [];
export function showSelections(list) {
  while (selRings.length < Math.min(list.length, 300)) selRings.push(ring(0xffd166, 0.85));
  selRings.forEach((r, k) => { const o = list[k]; if (o && k > 0) setRing(r, o.x, o.z, o.r + 1.2); else r.visible = false; });
  if (list[0]) setRing(V.sel, list[0].x, list[0].z, list[0].r + 1.5); else V.sel.visible = false;
}
// a rectangle on the ground (the region being copied)
let boxLine = null;
export function showBox(a, b) {
  if (!boxLine) { boxLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0x9be7ff, dashSize: 2, gapSize: 1.2, depthTest: false })); boxLine.renderOrder = 5; scene.add(boxLine); }
  if (!a) { boxLine.visible = false; return; }
  const pts = [], T = V.S.T, edge = (x0, z0, x1, z1) => { for (let t = 0; t <= 1.0001; t += 0.05) { const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; pts.push(new THREE.Vector3(x, T.groundY(x, z) + 0.4, z)); } };
  edge(a.x, a.z, b.x, a.z); edge(b.x, a.z, b.x, b.z); edge(b.x, b.z, a.x, b.z); edge(a.x, b.z, a.x, a.z);
  boxLine.geometry.dispose(); boxLine.geometry = new THREE.BufferGeometry().setFromPoints(pts); boxLine.computeLineDistances(); boxLine.visible = true;
}
// a grid drawn on the ground every `step` metres (brighter every fifth line); it shares the ground's geometry
let gridMesh = null;
export function showGrid(step) {
  if (!step) { if (gridMesh) gridMesh.visible = false; return; }
  const T = V.S.T, px = 2048, c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), k = px / T.SIZE;
  for (let n = 0, v = -T.HALF; v <= T.HALF + 0.01; v += step, n++) {
    g.strokeStyle = n % 5 ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.5)'; g.lineWidth = n % 5 ? 1.5 : 2.5;
    const p = (v + T.HALF) * k; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, px); g.moveTo(0, p); g.lineTo(px, p); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  if (!gridMesh) { gridMesh = new THREE.Mesh(V.terrain.geometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); gridMesh.renderOrder = 3; scene.add(gridMesh); }
  if (gridMesh.material.map) gridMesh.material.map.dispose();
  gridMesh.material.map = tex; gridMesh.material.needsUpdate = true; gridMesh.geometry = V.terrain.geometry; gridMesh.visible = true;
}
// where an object is on screen (for box-select)
const pv = new THREE.Vector3();
export function onScreen(camera, x, z, w, h) { pv.set(x, V.S.T.groundY(x, z) + 1, z).project(camera); return pv.z < 1 ? [(pv.x + 1) / 2 * w, (1 - pv.y) / 2 * h] : null; }
