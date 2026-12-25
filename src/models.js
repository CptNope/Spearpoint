// Low-poly mesh builders. Each returns plain references the sim animates.
import { THREE, scene, flat, TAU } from './engine.js';
import { TEAM } from './config.js';
import { part, track, skin } from './instancing.js';

const SELM = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.9, depthWrite: false });
const RING = new THREE.RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2);

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function add(g, geo, mat, x, y, z, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) { m.castShadow = true; m.receiveShadow = true; } g.add(m); return m; }
function selRing(g, r) { const ring = add(g, RING, SELM, 0, 0.1, 0, false); ring.scale.setScalar(r); ring.visible = false; ring.renderOrder = 2; return ring; }

/* ---------- merged vertex-coloured parts (one draw call per rigid piece) ---------- */
export const VCM = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
const _c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// a part: geometry + colour + transform
function P(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return { geo, col, m: new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1)) }; }
// a box stretched between two points (limbs)
function between(a, b, t, col, d) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  return { geo: new THREE.BoxGeometry(t, d ?? t, len), col, m: new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Z, dir.normalize()), V3(1, 1, 1)) };
}
export function merge(parts) {
  let n = 0;
  const gs = parts.map(p => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); g.applyMatrix4(p.m); n += g.attributes.position.count; return [g, p.col]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const [g, c] of gs) {
    const k = g.attributes.position.count; _c.set(c);
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = _c.r; col[(o + i) * 3 + 1] = _c.g; col[(o + i) * 3 + 2] = _c.b; }
    o += k; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere(); return out;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CYZ = (r1, r2, len, seg = 8) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateX(Math.PI / 2);   // cylinder along z
const SPH = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const HALF_SPH = r => new THREE.SphereGeometry(r, 10, 5, 0, TAU, 0, Math.PI / 2);
const MESH = (geo, shadow = true) => { const m = new THREE.Mesh(geo, VCM); m.castShadow = shadow; m.receiveShadow = shadow; return m; };
// units draw their parts through instancing.js (ADR 0034): a placeholder per part, one InstancedMesh per geometry
const UMESH = (geo, shadow = true) => part(geo, VCM, shadow);

/* ---------- infantry ---------- */
const C = { skin: 0xd6a57a, boot: 0x2a2420, glove: 0x2b2b2b, pack: 0x6b6248, pouch: 0x3b3a30, belt: 0x2b2620, metal: 0x24272a, poly: 0x34302c, scope: 0x111315, tube: 0x4a5a3a, goggle: 0x1a1d22, lens: 0x6fb6d8 };
const TOOLKIT = flat(0xe0a526);
// shared rather than built per unit, so they instance: the radio antenna (soldier, vehicle) and the engineer's pack
const ANT_GEO = merge([P(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), 0x26292c)]), VANT_GEO = merge([P(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), 0x26292c)]), KIT_GEO = merge([P(B(0.36, 0.22, 0.2), 0xe0a526)]);
export const HIP_Y = 0.95, SHOULDER_Y = 1.49, EYE_Y = 1.7;   // heights used by sim, camera and hitboxes
// per role: weapon parts in rig space (rig origin = shoulder centre, +z forward, -x = soldier's right) and the muzzle point
const WEAPON = {
  rifle: { muzzle: [-0.14, -0.02, 0.9], hands: [[-0.14, -0.11, 0.22], [-0.11, -0.07, 0.5]], parts: () => [
    P(B(0.05, 0.09, 0.2), C.poly, -0.14, -0.05, 0.08), P(B(0.06, 0.09, 0.28), C.metal, -0.14, -0.03, 0.3), P(B(0.045, 0.13, 0.07), C.metal, -0.14, -0.13, 0.33, 0.25),
    P(B(0.04, 0.09, 0.045), C.poly, -0.14, -0.1, 0.21, -0.3), P(B(0.065, 0.07, 0.24), C.poly, -0.14, -0.03, 0.56), P(CYZ(0.013, 0.013, 0.24), C.metal, -0.14, -0.02, 0.78),
    P(B(0.022, 0.04, 0.06), C.metal, -0.14, 0.035, 0.3)] },
  gunner: { muzzle: [-0.14, -0.02, 1.03], hands: [[-0.14, -0.12, 0.22], [-0.09, -0.1, 0.55]], parts: () => [
    P(B(0.06, 0.1, 0.2), C.poly, -0.14, -0.05, 0.07), P(B(0.085, 0.12, 0.38), C.metal, -0.14, -0.02, 0.33), P(B(0.11, 0.13, 0.13), C.pouch, -0.1, -0.14, 0.32),
    P(B(0.04, 0.09, 0.045), C.poly, -0.14, -0.11, 0.2, -0.3), P(CYZ(0.022, 0.022, 0.45), C.metal, -0.14, -0.01, 0.78), P(B(0.02, 0.05, 0.16), C.metal, -0.14, 0.06, 0.32),
    P(B(0.012, 0.012, 0.2), C.metal, -0.17, -0.06, 0.88, 0.2), P(B(0.012, 0.012, 0.2), C.metal, -0.11, -0.06, 0.88, 0.2)] },
  marksman: { muzzle: [-0.14, -0.02, 1.13], hands: [[-0.14, -0.11, 0.22], [-0.11, -0.07, 0.55]], parts: () => [
    P(B(0.05, 0.1, 0.24), C.poly, -0.14, -0.05, 0.08), P(B(0.06, 0.08, 0.3), C.metal, -0.14, -0.03, 0.33), P(B(0.04, 0.1, 0.05), C.metal, -0.14, -0.12, 0.36),
    P(B(0.04, 0.09, 0.045), C.poly, -0.14, -0.1, 0.21, -0.3), P(B(0.06, 0.06, 0.26), C.poly, -0.14, -0.04, 0.6), P(CYZ(0.012, 0.014, 0.42), C.metal, -0.14, -0.02, 0.92),
    P(CYZ(0.028, 0.028, 0.28), C.scope, -0.14, 0.07, 0.32), P(CYZ(0.036, 0.03, 0.05), C.scope, -0.14, 0.07, 0.47), P(B(0.02, 0.04, 0.03), C.metal, -0.14, 0.03, 0.26), P(B(0.02, 0.04, 0.03), C.metal, -0.14, 0.03, 0.4)] },
  rocket: { muzzle: [-0.16, 0.09, 0.8], hands: [[-0.15, -0.03, 0.18], [-0.13, -0.01, 0.42]], parts: () => [
    P(CYZ(0.07, 0.07, 1.2, 10), C.tube, -0.16, 0.09, 0.18), P(CYZ(0.085, 0.07, 0.12, 10), C.metal, -0.16, 0.09, 0.76), P(CYZ(0.08, 0.09, 0.14, 10), C.metal, -0.16, 0.09, -0.4),
    P(B(0.04, 0.1, 0.05), C.poly, -0.16, -0.02, 0.18, -0.2), P(B(0.04, 0.09, 0.05), C.poly, -0.16, -0.01, 0.42), P(B(0.05, 0.06, 0.1), C.scope, -0.07, 0.12, 0.25)] },
  engineer: { muzzle: [-0.14, -0.02, 0.67], hands: [[-0.14, -0.11, 0.2], [-0.11, -0.08, 0.42]], parts: () => [
    P(B(0.05, 0.08, 0.16), C.poly, -0.14, -0.05, 0.07), P(B(0.06, 0.1, 0.26), C.metal, -0.14, -0.03, 0.29), P(B(0.04, 0.15, 0.05), C.metal, -0.14, -0.14, 0.34, 0.1),
    P(B(0.04, 0.09, 0.045), C.poly, -0.14, -0.1, 0.2, -0.3), P(CYZ(0.016, 0.016, 0.22), C.metal, -0.14, -0.02, 0.55), P(B(0.02, 0.03, 0.05), C.metal, -0.14, 0.03, 0.28)] },
};
export const MUZZLE = Object.fromEntries(Object.entries(WEAPON).map(([k, w]) => [k, w.muzzle]));
function armParts(w, sleeve) {
  const [rh, lh] = w.hands.map(h => V3(...h));
  const rs = V3(-0.22, 0, -0.02), ls = V3(0.22, 0, -0.02);
  const re = V3(-0.27, -0.22, 0.04), le = V3(0.12, -0.24, 0.24);
  return [between(rs, re, 0.1, sleeve), between(re, rh, 0.085, sleeve), between(ls, le, 0.1, sleeve), between(le, lh, 0.085, sleeve),
    P(B(0.08, 0.09, 0.09), C.glove, rh.x, rh.y, rh.z), P(B(0.08, 0.09, 0.09), C.glove, lh.x, lh.y, lh.z)];
}
const geoCache = new Map();
function cached(key, fn) { if (!geoCache.has(key)) { const g = fn(); g.name = key; geoCache.set(key, g); } return geoCache.get(key); }
export function rigGeo(team, role) { const T = TEAM[team]; return cached(`rig_${role}_${team}`, () => merge([...WEAPON[role].parts(), ...armParts(WEAPON[role], T.body)])); }
// three figures share the built body: the engineer's yellow helmet and the marksman are told apart by the detailed models
export const FIGURE = role => (role === 'engineer' || role === 'marksman' ? role : 'trooper');
export function bodyGeo(team, role) {
  const T = TEAM[team], kind = FIGURE(role);
  return cached(`body_${kind}_${team}`, () => merge([
    P(B(0.36, 0.16, 0.22), T.dark, 0, 0.02, 0), P(B(0.38, 0.05, 0.24), C.belt, 0, 0.1, 0),
    P(B(0.42, 0.46, 0.24), T.body, 0, 0.35, 0), P(B(0.46, 0.34, 0.3), T.dark, 0, 0.38, 0.0),
    P(B(0.1, 0.1, 0.06), C.pouch, -0.13, 0.28, 0.17), P(B(0.1, 0.1, 0.06), C.pouch, 0, 0.28, 0.17), P(B(0.1, 0.1, 0.06), C.pouch, 0.13, 0.28, 0.17),
    P(B(0.56, 0.12, 0.24), T.body, 0, 0.56, 0), P(B(0.1, 0.08, 0.1), C.skin, 0, 0.65, 0),
    P(SPH(0.12, 10, 8), C.skin, 0, 0.75, 0.01), P(HALF_SPH(0.155), kind === 'engineer' ? 0xe0a526 : T.body, 0, 0.77, 0), P(CYZ(0.162, 0.17, 0.03, 12).rotateX(-Math.PI / 2), T.dark, 0, 0.775, 0),
    P(B(0.21, 0.04, 0.06), C.goggle, 0, 0.83, 0.12), P(B(0.07, 0.025, 0.02), C.lens, -0.05, 0.83, 0.155), P(B(0.07, 0.025, 0.02), C.lens, 0.05, 0.83, 0.155),
    P(B(0.32, 0.38, 0.16), C.pack, 0, 0.38, -0.21), P(CYZ(0.06, 0.06, 0.34).rotateY(Math.PI / 2), T.dark, 0, 0.6, -0.21), P(B(0.12, 0.12, 0.08), C.pouch, 0.12, 0.25, -0.3),
  ]));
}
const legGeo = (team, side) => cached(`thigh${side}_${team}`, () => merge([P(B(0.15, 0.45, 0.17), TEAM[team].dark, 0, -0.225, 0)]));
const shinGeo = (team, side) => cached(`shin${side}_${team}`, () => merge([P(B(0.13, 0.42, 0.15), TEAM[team].dark, 0, -0.21, 0), P(B(0.14, 0.1, 0.06), C.pouch, 0, -0.03, 0.08), P(B(0.15, 0.1, 0.27), C.boot, 0, -0.45, 0.05)]));
// a tongue of flame: three crossed blades and a star across the bore, bright in the middle and fading to nothing at every edge
const FLASH_GEO = (() => {
  const pos = [], col = [], hot = [1.6, 1.15, 0.6], tri = (...v) => v.forEach(([x, y, z, k]) => { pos.push(x, y, z); col.push(hot[0] * k, hot[1] * k * k, hot[2] * k * k * k); });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 3, x = Math.cos(a) * 0.085 * s, y = Math.sin(a) * 0.085 * s; tri([0, 0, -0.02, 1], [x, y, 0.13, 0], [0, 0, 0.17, 0.9]); tri([0, 0, 0.17, 0.9], [x, y, 0.13, 0], [0, 0, 0.5, 0]); }
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4, w = 0.22, p = (t, r, k) => [Math.cos(t) * r, Math.sin(t) * r, 0.03, k]; tri(p(0, 0, 0.9), p(a - w, 0.05, 0.1), p(a, 0.2, 0)); tri(p(0, 0, 0.9), p(a, 0.2, 0), p(a + w, 0.05, 0.1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
})();
const FLASHM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
function flashMesh(parent, at, scale = 1) { const f = new THREE.Mesh(FLASH_GEO, FLASHM); f.position.set(...at); f.scale.setScalar(scale); f.visible = false; parent.add(f); return f; }

export function makeInfantry(team, role) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';
  const legs = [-1, 1].map(s => { const L = s > 0 ? 'L' : 'R', th = UMESH(legGeo(team, L), false); th.position.set(0.11 * s, HIP_Y, 0); const sh = UMESH(shinGeo(team, L), false); sh.position.y = -0.45; th.add(sh); g.add(th); return [th, sh]; });
  const body = UMESH(bodyGeo(team, role)); body.position.y = HIP_Y; g.add(body);
  const rig = UMESH(rigGeo(team, role)); rig.position.y = SHOULDER_Y - HIP_Y; rig.rotation.order = 'YXZ'; body.add(rig);
  const fl = flashMesh(rig, MUZZLE[role], role === 'rocket' ? 1.8 : role === 'gunner' ? 1.2 : 1);
  const ant = UMESH(ANT_GEO, false); ant.position.set(0.1, 0.95, -0.24); body.add(ant);
  if (role === 'engineer') { const kit = UMESH(KIT_GEO, true); kit.position.set(0, 0.2, -0.33); body.add(kit); }   // yellow tool pack: engineers read at a glance
  const ring = selRing(g, 1);
  scene.add(g); track(g);
  return { g, body, rig, thL: legs[1][0], shL: legs[1][1], thR: legs[0][0], shR: legs[0][1], ant, ring, fl };
}
// seen from the soldier's own eyes, the right sleeve beside the cheek would fill the screen: leave it out
const eyeGeo = (geo, team) => cached(geo.name + '_eyes', () => {
  const g = geo.clone(), P = geo.attributes.position, K = geo.attributes.color, I = geo.index, keep = [], cloth = new THREE.Color(TEAM[team].body), sleeve = i => P.getX(i) < -0.1 && Math.abs(K.getX(i) - cloth.r) + Math.abs(K.getY(i) - cloth.g) + Math.abs(K.getZ(i) - cloth.b) < 0.01;
  for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!t.some(sleeve)) keep.push(...t); }
  g.setIndex(keep); return g;
});
// first-person viewmodel: the same arms-and-weapon rig, turned to face down the camera's -z
export function makeViewmodel(team, role) {
  const g = new THREE.Group();
  const base = rigGeo(team, role), art = skin(base.name), m = new THREE.Mesh(art ? eyeGeo(art.geo, team) : base, VCM); m.rotation.y = Math.PI; g.add(m);
  const mz = MUZZLE[role]; const fl = flashMesh(g, [-mz[0], mz[1], -mz[2]], role === 'rocket' ? 1.5 : 0.8); fl.rotation.y = Math.PI;
  return { g, fl, art: !!art };
}

/* ---------- vehicles ---------- */
const VC = { steel: 0x6d6f6a, dark: 0x2b2d2f, tread: 0x1f2022, glass: 0x9fc6e8, rubber: 0x1c1c1e, metal: 0x3a3c3e, light: 0xf5e6b0, olive: 0x4a5a3a };
// wheels per vehicle: radius, width, how far out, and where along the hull. The detailed models are cut to the same numbers
const WHEELS = {
  harvester: { r: 0.75, w: 0.72, x: 1.2, z: [1.6, -0.7, -2.14] },
  scout: { r: 0.49, w: 0.36, x: 0.95, z: [1.43, -1.26] },
  apc: { r: 0.49, w: 0.5, x: 1.1, z: [1.98, 0.96, 0, -0.97, -1.98] },
};
const wheelGeo = (type, team) => cached(`${type}wheel_${team}`, () => { const { r, w } = WHEELS[type]; return merge([P(CYL(r, r, w, 12).rotateZ(Math.PI / 2), VC.rubber), P(CYL(r * 0.55, r * 0.55, w + 0.02, 8).rotateZ(Math.PI / 2), VC.steel)]); });
// the pintle machine gun with its shield, shared by the scout car and the APC
const mgGeo = team => cached(`mg${team}`, () => merge([P(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 6), VC.dark, 0, -0.1, 0), P(B(0.2, 0.22, 0.5), VC.metal, 0, 0.18, 0.1), P(CYZ(0.035, 0.035, 0.9), VC.metal, 0, 0.2, 0.8), P(B(0.5, 0.35, 0.05), TEAM[team].dark, 0, 0.25, 0.32), P(B(0.14, 0.14, 0.16), VC.olive, 0.17, 0.12, 0.05)]));
// a heap of ore, growing up from the floor of the bed as the harvester fills
const oreGeo = () => cached('oreload', () => merge([P(B(2.3, 0.75, 2.7), 0xffffff, 0, 0.375, 0), ...[[-0.6, -0.7, 0.55], [0.5, -0.3, 0.7], [-0.3, 0.5, 0.75], [0.6, 0.8, 0.5]].map(([x, z, h]) => P(new THREE.ConeGeometry(0.75, h, 5), 0xffffff, x, 0.75 + h / 2, z, 0, x * 3))]));
export function makeVehicle(team, type) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; const T = TEAM[team];
  const r = { g, turret: null, barrel: null, fill: null, wheels: [], tracks: [], fl: null };
  if (WHEELS[type]) {
    const W = WHEELS[type]; r.roll = 1 / W.r;   // how far a wheel turns per metre
    for (const z of W.z) for (const sd of [-1, 1]) { const w = UMESH(wheelGeo(type, team), false); w.position.set(W.x * sd, W.r, z); w.rotation.y = sd < 0 ? Math.PI : 0; g.add(w); r.wheels.push(w); }   // the hub faces out
  }
  if (type === 'harvester') {
    g.add(UMESH(cached(`harvester_${team}`, () => merge([
      P(B(1.6, 0.7, 5.6), VC.steel, 0, 1.0, -0.3), P(B(2.6, 1.5, 1.7), T.body, 0, 2.05, 1.7), P(B(2.2, 0.6, 0.08), VC.glass, 0, 2.35, 2.56), P(B(0.08, 0.5, 1.2), VC.glass, 1.31, 2.35, 1.75), P(B(0.08, 0.5, 1.2), VC.glass, -1.31, 2.35, 1.75),
      P(B(2.7, 0.5, 3.2), T.dark, 0, 1.6, -1.65), P(B(2.75, 0.25, 3.3), T.color, 0, 1.4, -1.65), P(B(0.15, 1.2, 3.3), T.dark, -1.32, 2.0, -1.65), P(B(0.15, 1.2, 3.3), T.dark, 1.32, 2.0, -1.65), P(B(2.7, 1.2, 0.15), T.dark, 0, 2.0, -3.25), P(B(2.7, 1.2, 0.15), T.dark, 0, 2.0, -0.05), P(B(3.0, 0.2, 0.3), VC.dark, 0, 0.85, 2.75), P(B(0.3, 0.18, 0.06), VC.light, -0.9, 1.25, 2.72), P(B(0.3, 0.18, 0.06), VC.light, 0.9, 1.25, 2.72),
      P(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6), VC.dark, 1.15, 3.1, 0.9), P(B(2.4, 0.3, 0.6), VC.dark, 0, 0.8, 3.05), P(B(0.4, 0.4, 0.4), VC.olive, 1.1, 3.0, -2.2)]))));
    r.fill = new THREE.Mesh(oreGeo(), flat(0xf2c14e, { emissive: 0x5a3800, emissiveIntensity: 0.6 })); r.fill.position.set(0, 1.75, -1.65); r.fill.scale.y = 0.01; g.add(r.fill);
  } else if (type === 'scout') {
    g.add(UMESH(cached(`scout_${team}`, () => merge([
      P(B(2, 0.5, 3.6), T.body, 0, 0.9, 0), P(B(1.9, 0.3, 1.1), T.body, 0, 1.0, 1.45, -0.2), P(B(1.8, 0.45, 1.3), T.dark, 0, 1.35, -0.4), P(B(1.6, 0.5, 0.06), VC.glass, 0, 1.45, 0.62, -0.5),
      P(B(0.08, 1.0, 0.08), VC.dark, -0.85, 1.6, 0.4), P(B(0.08, 1.0, 0.08), VC.dark, 0.85, 1.6, 0.4), P(B(1.8, 0.08, 0.08), VC.dark, 0, 2.1, 0.4), P(B(0.08, 0.08, 1.4), VC.dark, -0.85, 2.1, -0.3), P(B(0.08, 0.08, 1.4), VC.dark, 0.85, 2.1, -0.3),
      P(B(0.35, 0.15, 0.05), VC.light, -0.65, 1.0, 1.82), P(B(0.35, 0.15, 0.05), VC.light, 0.65, 1.0, 1.82), P(B(0.5, 0.45, 0.4), VC.olive, 0.6, 1.3, -1.6), P(B(2.2, 0.12, 0.6), VC.dark, 0, 0.75, -1.55)]))));
    r.turret = new THREE.Group(); r.turret.position.set(0, 2.0, -0.1); g.add(r.turret);
    const driver = UMESH(bodyGeo(team)); driver.position.set(0.38, 0.62, 0.0); g.add(driver);
    r.turret.add(UMESH(mgGeo(team), false));
    r.fl = flashMesh(r.turret, [0, 0.2, 1.3], 1.6);
  } else if (type === 'apc') {
    // ten-wheeled hull, sloped glacis, rear ramp, a machine-gun cupola
    g.add(UMESH(cached(`apc_${team}`, () => merge([
      P(B(2.5, 1.2, 5.0), T.body, 0, 1.35, -0.1), P(B(2.4, 0.6, 1.1), T.body, 0, 1.3, 2.75, 0.5), P(B(2.3, 0.35, 4.4), T.dark, 0, 2.08, -0.3),
      P(B(2.2, 1.05, 0.12), T.dark, 0, 1.3, -2.66), P(B(0.5, 0.08, 0.08), VC.dark, 0, 1.75, -2.74),
      P(B(0.08, 0.3, 3.6), VC.dark, -1.27, 1.6, -0.2), P(B(0.08, 0.3, 3.6), VC.dark, 1.27, 1.6, -0.2),
      P(B(0.5, 0.4, 0.06), VC.glass, -0.6, 1.65, 3.1, -0.5), P(B(0.35, 0.15, 0.05), VC.light, -0.9, 1.15, 3.15), P(B(0.35, 0.15, 0.05), VC.light, 0.9, 1.15, 3.15),
      P(B(0.55, 0.35, 0.5), VC.olive, 0.75, 2.4, -1.6), P(B(0.6, 0.06, 0.6), T.color, -0.6, 2.27, -1.2)]))));
    r.turret = new THREE.Group(); r.turret.position.set(0, 2.45, 0.5); g.add(r.turret);
    r.turret.add(UMESH(mgGeo(team), false));
    r.fl = flashMesh(r.turret, [0, 0.2, 1.3], 1.6);
  } else if (type === 'arty') {
    // self-propelled howitzer: tracked hull, a big casemate at the back, a long barrel that elevates with range
    const rw = []; for (const x of [-1.55, 1.55]) for (let i = 0; i < 6; i++) rw.push(P(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 10).rotateZ(Math.PI / 2), VC.metal, x, 0.46, -2.0 + i * 0.8));
    g.add(UMESH(cached(`artyhull_${team}`, () => merge([
      P(B(2.6, 0.7, 4.8), T.body, 0, 1.0, 0), P(B(2.5, 0.45, 1.2), T.body, 0, 1.05, 2.6, 0.45),
      P(B(0.78, 0.85, 5.6), VC.tread, -1.55, 0.58, 0), P(B(0.78, 0.85, 5.6), VC.tread, 1.55, 0.58, 0), ...rw,
      P(B(0.85, 0.3, 5.4), T.dark, -1.55, 1.1, 0), P(B(0.85, 0.3, 5.4), T.dark, 1.55, 1.1, 0),
      P(B(1.8, 0.35, 0.5), VC.dark, 0, 0.9, -2.7), P(B(0.35, 0.18, 0.05), VC.light, -0.95, 1.2, 3.1), P(B(0.35, 0.18, 0.05), VC.light, 0.95, 1.2, 3.1)]))));
    r.turret = new THREE.Group(); r.turret.position.set(0, 1.75, -0.7); g.add(r.turret);
    r.turret.add(UMESH(cached(`artyturret_${team}`, () => merge([
      P(B(2.3, 1.3, 2.9), T.dark, 0, 0.45, -0.2), P(B(2.1, 0.35, 0.5), T.dark, 0, 0.95, 1.3, 0.4), P(B(0.6, 0.06, 0.6), T.color, 0.5, 1.12, -0.6),
      P(B(0.5, 0.35, 0.4), VC.olive, -0.75, 1.25, -1.1), P(B(0.12, 1.1, 0.12), VC.dark, 0.95, 1.4, -1.3)]))));
    r.barrel = new THREE.Group(); r.barrel.position.set(0, 0.55, 1.3); r.turret.add(r.barrel);
    r.barrel.add(UMESH(cached(`artygun_${team}`, () => merge([P(B(0.7, 0.6, 0.6), VC.dark, 0, 0, 0.1), P(CYZ(0.16, 0.18, 4.6), VC.metal, 0, 0, 2.5), P(CYZ(0.26, 0.26, 0.6), VC.dark, 0, 0, 4.7)])), false));
    r.fl = flashMesh(r.barrel, [0, 0, 5.1], 4.5);
  } else if (type === 'tank') {
    const wheels = []; for (const x of [-1.62, 1.62]) for (let i = 0; i < 6; i++) wheels.push(P(new THREE.CylinderGeometry(0.36, 0.36, 0.5, 10).rotateZ(Math.PI / 2), VC.metal, x, 0.48, -2.0 + i * 0.8));
    g.add(UMESH(cached(`tankhull_${team}`, () => merge([
      P(B(2.7, 0.75, 4.6), T.body, 0, 1.05, -0.1), P(B(2.6, 0.5, 1.4), T.body, 0, 1.1, 2.55, 0.45), P(B(2.6, 0.4, 0.9), T.body, 0, 0.75, 2.4, -0.35),
      P(B(0.82, 0.9, 5.6), VC.tread, -1.62, 0.6, 0), P(B(0.82, 0.9, 5.6), VC.tread, 1.62, 0.6, 0), ...wheels,
      P(B(0.9, 0.35, 5.4), T.dark, -1.62, 1.15, 0), P(B(0.9, 0.35, 5.4), T.dark, 1.62, 1.15, 0),
      P(B(1.6, 0.3, 0.6), VC.dark, 0, 1.3, -2.45), P(B(0.5, 0.3, 0.4), VC.olive, -0.8, 1.55, -2.2), P(B(0.5, 0.3, 0.4), VC.olive, 0.8, 1.55, -2.2),
      P(B(0.35, 0.18, 0.05), VC.light, -1.0, 1.25, 2.95), P(B(0.35, 0.18, 0.05), VC.light, 1.0, 1.25, 2.95)]))));
    r.turret = new THREE.Group(); r.turret.position.set(0, 1.85, -0.3); g.add(r.turret);
    r.turret.add(UMESH(cached(`tankturret_${team}`, () => merge([
      P(B(2.2, 0.75, 2.6), T.dark, 0, 0, -0.1), P(B(1.8, 0.5, 0.6), T.dark, 0, 0.0, 1.35, 0.35), P(B(2.0, 0.3, 0.8), T.dark, 0, -0.1, -1.6),
      P(new THREE.CylinderGeometry(0.35, 0.38, 0.35, 10), T.body, 0.55, 0.52, -0.35), P(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10), VC.dark, 0.55, 0.72, -0.35),
      P(B(0.7, 0.3, 0.5), VC.olive, -0.6, 0.48, -0.6), P(CYZ(0.08, 0.08, 0.35), VC.metal, -1.05, 0.2, 0.7), P(CYZ(0.08, 0.08, 0.35), VC.metal, 1.05, 0.2, 0.7),
      P(B(0.6, 0.06, 0.6), T.color, 0, 0.39, -0.3)]))));
    r.barrel = new THREE.Group(); r.barrel.position.set(0, 0.05, 1.5); r.turret.add(r.barrel);
    r.barrel.add(UMESH(cached(`tankgun_${team}`, () => merge([P(B(0.5, 0.45, 0.4), VC.dark, 0, 0, 0.1), P(CYZ(0.13, 0.16, 3.4), VC.metal, 0, 0, 1.8), P(CYZ(0.22, 0.22, 0.5), VC.metal, 0, 0, 1.6), P(CYZ(0.19, 0.19, 0.3), VC.dark, 0, 0, 3.55)])), false));
    r.fl = flashMesh(r.barrel, [0, 0, 3.7], 4);
  }
  r.ant = UMESH(VANT_GEO, false); r.ant.position.set(0.9, 2.4, -1.5); r.ant.visible = false; g.add(r.ant);
  r.ring = selRing(g, type === 'scout' ? 2 : type === 'apc' ? 2.5 : 2.8);
  scene.add(g); track(g);
  return r;
}

/* ---------- buildings ---------- */
// Structures draw through the instance pools too (ADR 0056): everything that never moves on its own is merged into one
// vertex-coloured geometry per team and type, plus a footing, so a base costs a few draw calls however big it gets.
const BC = { concrete: 0x8a8676, concrete2: 0x77736a, steel: 0x6d6f6a, door: 0x2b2d2f, roof: 0x5e5a50, gun: 0x26292c, pad: 0x4b4a44 };
const CYL = (a, b, h, n, m) => new THREE.CylinderGeometry(a, b, h, n, m);
// what a structure's body is made of (origin at the ground, front towards +z)
const SHELL = {
  // along the local x axis; rot turns it to the wall's direction
  wall: T => [P(B(2.25, 2.0, 0.85), BC.concrete, 0, 1.0, 0), P(B(2.3, 0.22, 0.95), T.color, 0, 2.1, 0)],
  gate: T => [...[-4.1, 4.1].flatMap(x => [P(B(1.3, 3.4, 1.3), BC.concrete, x, 1.7, 0), P(B(1.4, 0.3, 1.4), T.color, x, 3.35, 0)]), P(B(9.5, 0.5, 0.7), BC.steel, 0, 3.4, 0)],
  hq: T => [P(B(15, 3, 15), BC.concrete, 0, 1.5, 0), P(B(15.3, 0.6, 15.3), T.color, 0, 2.65, 0), P(B(10, 3, 10), BC.concrete2, 0, 4.5, -0.5), P(CYL(1.4, 1.8, 5, 8), BC.concrete, 3, 8, -3),
    P(new THREE.ConeGeometry(1.6, 0.8, 10).rotateX(Math.PI), BC.steel, 3, 11, -3), P(B(4, 2.4, 0.3), BC.door, 0, 1.2, 7.55), P(B(3, 1.2, 3), T.body, -2.5, 6.6, 0)],
  power: T => [P(B(8, 3.5, 7), BC.concrete, 0, 1.75, 0), P(B(8.2, 0.4, 7.2), T.color, 0, 3.2, 0), ...[-2.2, 2.2].map(x => P(CYL(1.3, 1.8, 6, 12), BC.concrete2, x, 5.5, -1.2)),
    P(B(2.6, 1.6, 2), BC.steel, -2.5, 4.3, 1.4), P(B(2, 2.2, 0.3), BC.door, 0, 1.1, 3.55)],
  refinery: T => [P(B(10, 5, 7), BC.concrete, 0, 2.5, -1), P(B(10.2, 0.5, 7.2), T.color, 0, 4.4, -1), ...[-3, 0.2, 3.4].map(x => P(CYL(1.5, 1.5, 7.5, 10), BC.steel, x, 3.75, -4.5)), P(B(4.5, 3, 0.3), BC.door, 0, 1.5, 2.6)],
  barracks: T => [P(B(12, 3.2, 7), BC.concrete, 0, 1.6, 0), P(CYL(4.2, 4.2, 12.4, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 0.95), T.dark, 0, 4.1, 0),
    P(B(2.2, 2.4, 0.3), BC.door, 0, 1.2, 3.55), P(B(12.2, 0.4, 7.2), T.color, 0, 2.9, 0)],
  factory: T => [P(B(15, 6, 12), BC.concrete, 0, 3, -1), P(B(15.2, 0.5, 12.2), T.color, 0, 5.6, -1), P(B(8, 5, 0.3), BC.door, 0, 2.5, 5.05), P(CYL(0.8, 1, 5, 8), BC.steel, 5.5, 8, -4.5), P(B(15.4, 0.8, 1.5), BC.roof, 0, 6.4, -1)],
  armory: T => [P(B(9, 3.5, 9), BC.concrete, 0, 1.75, 0), P(new THREE.SphereGeometry(3.6, 14, 8, 0, TAU, 0, Math.PI / 2), T.dark, 0, 3.5, 0), P(B(9.2, 0.4, 9.2), T.color, 0, 3.3, 0), P(B(2, 2.2, 0.3), BC.door, 0, 1.1, 4.55)],
  gtower: (T, R) => [P(CYL(R * 0.75, R, 3.6, 8), BC.concrete, 0, 1.8, 0), P(CYL(R * 0.78, R * 0.78, 0.4, 8), T.color, 0, 3.4, 0)],
};
SHELL.ctower = SHELL.gtower;
// a tower's turning head (origin at its pivot)
const HEAD = {
  gtower: T => [P(B(1.6, 1.1, 1.6), T.dark), P(B(0.12, 0.14, 1.4), BC.gun, -0.3, 0.1, 1.2), P(B(0.12, 0.14, 1.4), BC.gun, 0.3, 0.1, 1.2)],
  ctower: T => [P(B(2.2, 1.3, 2.4), T.dark), P(CYL(0.17, 0.2, 3, 8).rotateX(Math.PI / 2), BC.gun, 0, 0.1, 2.4)],
};
// the foundation that hides the slope (walls and gates get a footing that follows their line), and the refinery's dock
const footGeo = (type, D) => cached(`foot_${type}`, () => merge([
  D.wall ? P(B(type === 'gate' ? 9.4 : 2.3, 4, 1.3), BC.concrete2, 0, -1.9, 0) : P(CYL(D.r + 1.4, D.r + 1.8, 4, 20), BC.concrete2, 0, -1.8, 0),
  ...(type === 'refinery' ? [P(B(6, 0.25, 5), BC.pad, 0, 0.12, D.r + 1.5)] : [])]));
const chevGeo = () => cached('chevron', () => merge([P(B(0.9, 0.22, 0.2), 0xffcf5a)]));
const doorGeo = team => cached(`gatedoor_${team}`, () => merge([P(B(3.6, 2.6, 0.35), TEAM[team].dark)]));
const edgeGeo = (type, D) => cached(`edges_${type}`, () => new THREE.EdgesGeometry(D.wall ? B(type === 'gate' ? 9.5 : 2.3, D.h, 1.2) : B(D.r * 2, D.h, D.r * 2)));
const EDGEM = new THREE.LineBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.8 });

// D: the structure's row in config.js. ghost: a placement preview, made of ordinary see-through meshes instead of pooled parts
export function makeBuilding(team, type, D, ghost = false) {
  const g = new THREE.Group(), T = TEAM[team], R = D.r;
  const put = (parent, geo, x, y, z, cast = true) => { const o = ghost ? new THREE.Mesh(geo, GHOSTM) : part(geo, VCM, cast, true); o.position.set(x, y, z); parent.add(o); return o; };
  const body = new THREE.Group(); g.add(body);
  const r = { g, body, head: null, fl: null, chev: [], scaffold: null, ring: null };
  put(g, footGeo(type, D), 0, 0, 0, false);
  put(body, cached(`${type}_${team}`, () => merge(SHELL[type](T, R))), 0, 0, 0);
  // two door panels that slide into the pillars when your units come near (sim.js buildingVisual)
  if (type === 'gate') r.doors = [-1, 1].map(sd => put(body, doorGeo(team), sd * 1.75, 1.35, 0));
  // the coil glows at full output and dims when the plant is damaged or under construction (its own mesh: its colour is per plant)
  if (type === 'power') r.glow = add(body, box(1.9, 0.35, 0.4), new THREE.MeshBasicMaterial({ color: 0x7fe3ff, toneMapped: false }), -2.5, 5.35, 1.4, false);
  if (HEAD[type]) {
    const big = type === 'ctower';
    r.head = new THREE.Group(); r.head.position.y = 4.2; body.add(r.head);
    put(r.head, cached(`${type}head_${team}`, () => merge(HEAD[type](T))), 0, 0, 0);
    r.fl = flashMesh(r.head, [0, 0.1, big ? 4 : 1.95], big ? 4 : 1.8);
    r.fl.visible = false;
  }
  // level chevrons on the front
  for (let i = 0; i < 2; i++) { const c = put(g, chevGeo(), (i - 0.5) * 1.2, 0.55, R + 0.6, false); c.visible = false; r.chev.push(c); }
  const sb = new THREE.LineSegments(edgeGeo(type, D), EDGEM);
  sb.position.y = D.h / 2; g.add(sb); r.scaffold = sb;
  r.ring = add(g, new THREE.RingGeometry(R + 1.4, R + 1.9, 48).rotateX(-Math.PI / 2), SELM, 0, 0.35, 0, false); r.ring.visible = false;
  scene.add(g); if (!ghost) track(g);
  return r;
}
const GHOSTM = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.38, depthWrite: false });
// wall segments are tinted one by one (green where a segment can go, red where it can't)
const GHOST_OK = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.38, depthWrite: false });
const GHOST_BAD = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.38, depthWrite: false });
export function tintGhost(r, ok) { const m = ok ? GHOST_OK : GHOST_BAD; if (r.tint === m) return; r.tint = m; r.g.traverse(o => { if (o.isMesh) o.material = m; }); }
export function makeGhost(type, B) {
  const r = makeBuilding(0, type, B, true);
  r.g.traverse(o => { if (o.isMesh) { o.material = GHOSTM; o.castShadow = false; } });
  r.scaffold.visible = false;
  const rad = new THREE.Mesh(new THREE.RingGeometry(B.r + 0.5, B.r + 1, 40).rotateX(-Math.PI / 2), GHOSTM); rad.position.y = 0.4; r.g.add(rad);
  r.mat = GHOSTM;
  return r;
}
