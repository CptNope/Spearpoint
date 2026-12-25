// What a bridge looks like (ADR 0043, 0063): a timber trestle on stone piers. Boards lie across long beams, with a kerb, braced
// posts and two rails down each side, a stone abutment and gate pillars at each bank, and piers shaped to part the
// water. terrain.js decides where the deck is (deckY); its boards lie within 2 cm of that. All bridges are one mesh.
import { THREE } from './engine.js';
import { builtMaterial, ROCK, WOOD } from './ground.js';

const C = { board: 0x8c7a66, beam: 0x5f5145, post: 0x6f6152, rail: 0x82715f, iron: 0x3a3d40, stone: 0x99938a, cap: 0xaaa499 };
// a fixed scatter of numbers from 0 to 1, so a bridge looks the same every time it's drawn
const pick = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function bridgesMesh(T) {
  if (!T.BRIDGES.length) return null;
  const pos = [], nor = [], col = [], face = [], c = new THREE.Color(), tri = [0, 1, 2].map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nm = new THREE.Vector3(), nrm = new THREE.Matrix3(); let seed = 0;
  // one part: its texture is laid on in metres, with wood's grain along its longest side, starting somewhere new each time
  function part(geo, hex, kind, m, shade = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position; g.computeBoundingBox();
    const s = g.boundingBox.getSize(new THREE.Vector3()).toArray(), long = s.indexOf(Math.max(...s)), k = kind === WOOD ? 1 / 2.4 : 1 / 3.2, ou = pick(++seed), ov = pick(seed + 0.5);
    c.set(hex).multiplyScalar(shade * (0.88 + 0.24 * pick(seed + 0.25))); nrm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i += 3) {   // a triangle at a time, each seen along whichever axis it faces most
      for (let j = 0; j < 3; j++) tri[j].fromBufferAttribute(p, i + j);
      nm.crossVectors(e1.subVectors(tri[1], tri[0]), e2.subVectors(tri[2], tri[0])).normalize();
      const q = [Math.abs(nm.x), Math.abs(nm.y), Math.abs(nm.z)], out = q[0] > q[1] + 0.01 && q[0] > q[2] + 0.01 ? 0 : q[1] > q[2] + 0.01 ? 1 : 2, rest = [0, 1, 2].filter(x => x !== out), u = rest.includes(long) ? long : rest[0], w = rest.find(x => x !== u);
      nm.applyMatrix3(nrm).normalize();
      for (const v of tri) { const a = [v.x, v.y, v.z]; face.push(a[u] * k + ou, a[w] * k + ov, kind); v.applyMatrix4(m); pos.push(v.x, v.y, v.z); nor.push(nm.x, nm.y, nm.z); col.push(c.r, c.g, c.b); }
    }
  }
  for (const b of T.BRIDGES) {
    // build along the bridge's own axis (x across, z along it), then turn it onto its heading
    const head = Math.atan2(b.ux, b.uz), at = (x, z) => [b.x0 + x * b.uz + z * b.ux, b.z0 - x * b.ux + z * b.uz], dy = z => { const [wx, wz] = at(0, z); return T.deckY(b, wx, wz); };
    const put = (geo, hex, kind, x, y, z, rx = 0, rz = 0, shade = 1) => { const [wx, wz] = at(x, z); part(geo, hex, kind, new THREE.Matrix4().compose(new THREE.Vector3(wx, y, wz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, head, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)), shade); };
    const box = (w, h, d, ...a) => put(new THREE.BoxGeometry(w, h, d), ...a), slope = (z, d = 0.5) => -Math.atan2(dy(Math.min(b.L, z + d)) - dy(Math.max(0, z - d)), Math.min(b.L, z + d) - Math.max(0, z - d));
    // boards
    const n = Math.max(8, Math.round(b.L / 0.46)), step = b.L / n;
    for (let i = 0; i < n; i++) { const z = (i + 0.5) * step, j = pick(seed + i * 3.7); box(b.w * 2 + 0.1 + j * 0.16, 0.1, step - 0.035, C.board, WOOD, (j - 0.5) * 0.1, dy(z) - 0.05 + (pick(seed + i) - 0.5) * 0.02, z, slope(z), 0, 0.82 + 0.36 * pick(i * 1.9 + seed)); }
    // beams, kerbs, rails and posts, one bay at a time
    const m = Math.max(3, Math.round(b.L / 2.6)), bay = b.L / m;
    for (let i = 0; i < m; i++) {
      const za = i * bay, zm = za + bay / 2, ya = dy(za), yb = dy(za + bay), ym = (ya + yb) / 2, tilt = -Math.atan2(yb - ya, bay), len = Math.hypot(bay, yb - ya) + 0.03;
      for (const x of [-b.w + 0.45, 0, b.w - 0.45]) box(0.3, 0.42, len, C.beam, WOOD, x, ym - 0.31, zm, tilt);
      for (const s of [-1, 1]) {
        const x = s * (b.w - 0.06);
        box(0.22, 0.18, len, C.beam, WOOD, x, ym + 0.09, zm, tilt);
        box(0.2, 0.09, len, C.rail, WOOD, x, ym + 1.08, zm, tilt); box(0.07, 0.14, len, C.rail, WOOD, x, ym + 0.62, zm, tilt);
      }
    }
    for (let i = 0; i <= m; i++) for (const s of [-1, 1]) {
      const z = Math.min(b.L - 0.12, Math.max(0.12, i * bay)), y = dy(z), x = s * (b.w + 0.1);
      box(0.18, 1.6, 0.18, C.post, WOOD, x, y + 0.27, z);
      box(0.1, 0.9, 0.1, C.beam, WOOD, x + s * 0.24, y + 0.12, z, 0, s * 0.5);   // a brace, from the end of a cross beam
      box(b.w + 0.7, 0.2, 0.2, C.beam, WOOD, s * (b.w + 0.7) / 2, y - 0.3, z);
      box(0.22, 0.2, 0.22, C.iron, ROCK, x, y - 0.02, z, 0, 0, 0.8);
    }
    // piers: a wall of stone with a pointed end up and down stream, on a wider foot, under a cap
    const count = Math.max(1, Math.round(b.L / 16));
    for (let i = 1; i <= count; i++) {
      const z = (i / (count + 1)) * b.L, top = dy(z) - 0.52, bed = Math.min(...[-b.w, 0, b.w].map(x => { const [wx, wz] = at(x, z); return T.terrainY(wx, wz); })) - 0.6, h = top - 0.35 - bed; if (h < 0.4) continue;
      const w = b.w * 2 - 0.4, wedge = (r, t) => new THREE.CylinderGeometry(r, r, t, 4);
      box(w + 1.5, 0.35, 1.7, C.cap, ROCK, 0, top - 0.175, z);
      box(w, h, 1.3, C.stone, ROCK, 0, bed + h / 2, z); box(w + 0.7, Math.min(h, 1.3), 1.9, C.stone, ROCK, 0, bed + Math.min(h, 1.3) / 2, z, 0, 0, 0.85);
      for (const s of [-1, 1]) put(wedge(0.65, h), C.stone, ROCK, s * w / 2, bed + h / 2, z);
    }
    // the banks: an abutment under each end, and a pillar each side of the way on
    for (const [z, s] of [[0, 1], [b.L, -1]]) {
      const y = dy(z); box(b.w * 2 + 1.1, 2.6, 1.4, C.stone, ROCK, 0, y - 1.42, z + s * 0.45);
      for (const x of [-b.w - 0.28, b.w + 0.28]) { box(0.62, 2.7, 0.62, C.stone, ROCK, x, y + 0.05, z); box(0.8, 0.18, 0.8, C.cap, ROCK, x, y + 1.48, z); put(new THREE.ConeGeometry(0.5, 0.3, 4).rotateY(Math.PI / 4), C.cap, ROCK, x, y + 1.72, z); }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['face', face, 3]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), k));
  g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, builtMaterial()); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
