// A capture point's look (ADR 0061), shared by the game and the map editor: a paved base with a steel flagpole, twelve
// ground lamps and a painted line around the ten metres you fight for, and a cloth flag that moves in the wind. The
// line, the lamps, the disc and the flag take the owner's colour: sim.js sets it on their materials.
import { THREE, TAU } from './engine.js';
import { merge, VCM } from './models.js';

export const NEUTRAL = 0xf2e6cc;
const R = 10, W = 3.2, H = 1.9;   // the point's radius; the flag's width and height
const M = (x, y, z, ry = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
const around = (n, r, y, make, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + turn; return make(M(Math.sin(a) * r, y, Math.cos(a) * r, a)); });
let G = null;
const geos = () => G || (G = {
  // the pole and everything made of stone: one mesh, coloured per part. Kept low, because units can walk across it
  stand: merge([
    { geo: new THREE.CylinderGeometry(1.75, 1.95, 0.12, 8), col: 0x8b857a, m: M(0, 0.06, 0, TAU / 16) },
    { geo: new THREE.CylinderGeometry(1.05, 1.25, 0.12, 8), col: 0xa39c8f, m: M(0, 0.18, 0, TAU / 16) },
    { geo: new THREE.CylinderGeometry(0.34, 0.4, 0.1, 12), col: 0x4b5157, m: M(0, 0.28, 0) },
    ...around(4, 0.27, 0.32, m => ({ geo: new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), col: 0x23272b, m })),
    ...around(4, 0.17, 0.5, m => ({ geo: new THREE.BoxGeometry(0.03, 0.36, 0.16), col: 0x4b5157, m }), TAU / 8),
    { geo: new THREE.CylinderGeometry(0.065, 0.1, 8.5, 10), col: 0xb4b9bd, m: M(0, 4.5, 0) },
    { geo: new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), col: 0x4b5157, m: M(0, 8.74, 0) },
    { geo: new THREE.SphereGeometry(0.15, 10, 7), col: 0xd6a945, m: M(0, 8.9, 0) },
    { geo: new THREE.BoxGeometry(0.02, 7.5, 0.02), col: 0xd8d0bd, m: M(-0.13, 4.95, 0) },   // the halyard and its cleat
    { geo: new THREE.BoxGeometry(0.06, 0.22, 0.05), col: 0x23272b, m: M(-0.11, 1.25, 0) },
    ...around(12, R, 0.05, m => ({ geo: new THREE.CylinderGeometry(0.26, 0.34, 0.16, 8), col: 0x7d776d, m }), TAU / 24),
  ]),
  line: (() => {   // the painted line, and the lamps' lit tops
    const flat = g => { const n = g.index ? g.toNonIndexed() : g; return n.attributes.position.array; };
    const parts = [flat(new THREE.RingGeometry(R - 0.11, R + 0.11, 96).rotateX(-Math.PI / 2).translate(0, 0.05, 0)), ...around(12, R, 0.145, m => flat(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 8).applyMatrix4(m)), TAU / 24)];
    const g = new THREE.BufferGeometry(), a = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { a.set(p, o); o += p.length; }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return g;
  })(),
  disc: (() => {   // strongest at its rim, clear in the middle
    const g = new THREE.RingGeometry(0.01, R, 48, 6).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4).fill(1);
    for (let i = 0; i < p.count; i++) c[i * 4 + 3] = 0.2 + 1.1 * (Math.hypot(p.getX(i), p.getZ(i)) / R) ** 3;
    g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
  })(),
  cloth: new THREE.PlaneGeometry(W, H, 14, 4).translate(W / 2 + 0.08, 0, 0),
});

// the flag's device: a white spear (dark on the neutral flag), and a hem along the edge
let emblem = null;
function device() {
  if (emblem) return emblem;
  const c = document.createElement('canvas'); c.width = 256; c.height = 152; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 152); g.translate(128, 76);
  g.fillStyle = '#f00'; g.rotate(0.9); g.beginPath(); g.moveTo(0, -78); g.lineTo(17, -34); g.lineTo(6, -16); g.lineTo(-6, -16); g.lineTo(-17, -34); g.closePath(); g.fill();
  g.fillRect(-14, -12, 28, 7); g.fillRect(-4, -5, 8, 80);
  g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = '#0f0'; g.lineWidth = 9; g.strokeRect(0, 0, 256, 152);
  emblem = new THREE.CanvasTexture(c); emblem.anisotropy = 4; return emblem;
}
const time = { value: 0 };
function clothMaterial(phase) {
  const m = new THREE.MeshStandardMaterial({ color: NEUTRAL, side: THREE.DoubleSide, roughness: 0.9 });
  m.userData.shader = m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { windT: time, device: { value: device() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float windT; varying vec2 vCloth;')
      // held fast at the pole, looser towards the end; the slope of the same wave gives the light
      .replace('#include <beginnormal_vertex>', `float fx = position.x / ${W.toFixed(1)}, fw = position.x * 2.1 - windT * 5.2 + position.y * 0.5 + ${phase.toFixed(2)};
        vec3 objectNormal = normalize(vec3(-(cos(fw) * 0.52 * fx + sin(fw) * 0.08), 0.0, 1.0));`)
      .replace('#include <begin_vertex>', `vCloth = uv; vec3 transformed = position; transformed.z += sin(fw) * 0.25 * fx; transformed.y -= fx * fx * 0.18; transformed.x -= fx * 0.1;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D device; varying vec2 vCloth;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mark = texture2D(device, vCloth).rgb, ink = dot(diffuseColor.rgb, vec3(0.3333)) > 0.6 ? vec3(0.09, 0.1, 0.11) : vec3(0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.3 * mark.g), ink, mark.r);`);
  };
  m.customProgramCacheKey = () => 'cloth' + phase.toFixed(2);
  return m;
}
// lay the line, the disc and the lamps on the ground, which can fall away towards the edge of a point; a lamp goes down
// in one piece, by the ground under its middle
function drape(geo, x, y, z, ground) {
  const g = geo.clone(), p = g.attributes.position, drop = new Map();
  for (let i = 0; i < p.count; i++) {
    let px = p.getX(i), pz = p.getZ(i); const r = Math.hypot(px, pz); if (geo === G.stand && r < R / 2) continue;   // the base stays level
    if (geo === G.stand || p.getY(i) > 0.1) { const a = (Math.round((Math.atan2(px, pz) - TAU / 24) / (TAU / 12)) * TAU) / 12 + TAU / 24; px = Math.sin(a) * R; pz = Math.cos(a) * R; }
    const k = px.toFixed(2) + pz.toFixed(2); if (!drop.has(k)) drop.set(k, ground(x + px, z + pz) - y);
    p.setY(i, p.getY(i) + drop.get(k));
  }
  g.computeBoundingSphere(); return g;
}
const LAID = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };   // drawn just in front of the ground it lies on
// the parts of one capture point at (x, z), on ground(x, z)
export function capturePoint(x, z, ground) {
  const G = geos(), y = ground(x, z), on = geo => drape(geo, x, y, z, ground), at = (m, h = 0) => { m.position.set(x, y + h, z); return m; };
  const disc = at(new THREE.Mesh(on(G.disc), new THREE.MeshBasicMaterial({ ...LAID, color: NEUTRAL, transparent: true, vertexColors: true, opacity: 0.14, depthWrite: false })), 0.04);
  const ring = at(new THREE.Mesh(on(G.line), new THREE.MeshBasicMaterial({ ...LAID, color: NEUTRAL })));
  const pole = at(new THREE.Mesh(on(G.stand), VCM)); pole.castShadow = pole.receiveShadow = true;
  const flag = at(new THREE.Mesh(G.cloth, clothMaterial(x * 0.13)), 1.6); flag.castShadow = true; flag.onBeforeRender = () => { time.value = performance.now() / 1000; };
  return { disc, ring, pole, flag };
}
