// Trees, rocks, ore crystals and sandbags (ADR 0060). world.js says where each one stands and hands over plain built
// shapes; art.js later swaps in detailed models. From then on every frame draws only what the camera can see, with a
// lighter copy for whatever is far away. Which model a tree or rock gets comes from its position, so a map always looks
// the same and the simulation's random numbers aren't touched.
import { THREE, scene, camera, SUN } from './engine.js';

const SETS = new Map();   // kind → { items: [{ m, art }], built: [InstancedMesh], looks: [{ near, far }] or null, reach, dirty }
const _s = new THREE.Sphere(), _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _o = new THREE.Object3D(), seenFrom = new THREE.Matrix4();
export const pickAt = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };
// the lowest ground within r of a spot, so a rock on a slope is sunk into it, not left hanging over its downhill side
export const lowest = (y, x, z, r) => Math.min(y(x, z), y(x + r, z), y(x - r, z), y(x, z + r), y(x, z - r));

// place(o, t) stands the built shape, placeArt(o, t) the detailed one. reach: how far one of them and its shadow extend,
// in metres; far: beyond this many metres the lighter copy is drawn
export function scatter(kind, list, built, place, placeArt, { reach, far, shadow = true }) {
  const set = { kind, place, placeArt, reach, far, shadow, looks: null, dirty: true, items: list.map(t => ({ t, m: new THREE.Matrix4(), pick: pickAt(t.x, t.z) })) };
  set.built = built.map(([geo, mat]) => mesh(geo, mat, list.length, shadow));
  for (const b of set.built) b.count = list.length;
  SETS.set(kind, set); restand(kind); return set;
}
function mesh(geo, mat, n, shadow) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
}
// work out where each one stands again (ore shrinks as it's mined)
export function restand(kind, only = null) {
  const set = SETS.get(kind); if (!set) return;
  set.items.forEach((it, i) => {
    if (only && !only(it.t)) return;
    _o.rotation.set(0, 0, 0); _o.scale.setScalar(1); (set.looks ? set.placeArt : set.place)(_o, it.t); _o.updateMatrix(); it.m.copy(_o.matrix);
    if (!set.looks) for (const b of set.built) b.setMatrixAt(i, it.m);
  });
  for (const b of set.built) b.instanceMatrix.needsUpdate = true;
  set.dirty = true;
}
// looks: [{ near, far, mat }], one per variety
export function dress(kind, looks) {
  const set = SETS.get(kind); if (!set) return;
  for (const b of set.built) { scene.remove(b); b.dispose(); } set.built = [];
  set.looks = looks.map((l, k) => {
    const mine = set.items.filter(it => Math.floor(it.pick * looks.length) === k), [near, far] = [l.near, l.far].map(g => { const m = mesh(g, l.mat, mine.length, set.shadow); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; return m; });
    return { near, far, mine };
  });
  restand(kind);
}
export const dressed = kind => !!(SETS.get(kind) && SETS.get(kind).looks);
export function drawScenery() {
  camera.updateMatrixWorld(); _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const moved = !seenFrom.equals(_m), zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(55 * Math.PI / 360), eye = camera.position;
  if (moved) seenFrom.copy(_m); _f.setFromProjectionMatrix(_m);
  for (const set of SETS.values()) {
    if (!set.looks || !(moved || set.dirty)) continue;
    set.dirty = false; const r = set.reach, far2 = (set.far / zoom) ** 2;
    for (const { near, far, mine } of set.looks) {
      let n = 0, f = 0;
      for (const { m } of mine) {
        const e = m.elements, k = Math.hypot(e[4], e[5], e[6]); if (k < 0.001) continue;   // mined out
        // the test covers its shadow too, which falls away from the sun and may show when the thing itself doesn't
        _s.center.set(e[12] - SUN.x * r * 0.5, e[13], e[14] - SUN.z * r * 0.5); _s.radius = r * Math.max(1, k); if (!_f.intersectsSphere(_s)) continue;
        if ((e[12] - eye.x) ** 2 + (e[13] - eye.y) ** 2 + (e[14] - eye.z) ** 2 < far2) near.setMatrixAt(n++, m); else far.setMatrixAt(f++, m);
      }
      for (const [q, c] of [[near, n], [far, f]]) { q.count = c; q.visible = c > 0; q.instanceMatrix.needsUpdate = true; }
    }
  }
}
export const sceneryStats = () => Object.fromEntries([...SETS.values()].map(s => [s.kind, { items: s.items.length, near: s.looks ? s.looks.reduce((n, l) => n + l.near.count, 0) : 0, far: s.looks ? s.looks.reduce((n, l) => n + l.far.count, 0) : 0, art: !!s.looks }]));
