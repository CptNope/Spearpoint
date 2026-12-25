// Instanced unit rendering (ADR 0034). Soldiers and vehicles keep their Object3D hierarchy (hips, legs, rig, turret,
// barrel, wheels), so animation code is unchanged, but their parts are invisible placeholders. Each frame, flush()
// copies every visible placeholder's world matrix into one InstancedMesh per (geometry, shadow) pair, so a whole army
// is a few dozen draw calls instead of seven or eight per soldier.
import { THREE, scene, camera } from './engine.js';

const POOLS = new Map();   // key → { mesh, n, geo, mat, shadow, recv, base }; base: the geometry the pool was made for
const MODELS = new Set();   // unit roots whose placeholders get drawn
const SKINS = new Map();   // geometry name → { geo, mat, farGeo }: a detailed model that replaces that part (ADR 0057)
export const skin = name => SKINS.get(name);
function pool(geo, mat, shadow, recv) {
  const key = geo.uuid + (shadow ? '+s' : '') + (recv ? '+r' : '');
  let p = POOLS.get(key);
  if (!p) { p = { geo, mat, ...SKINS.get(geo.name), base: geo, shadow, recv, n: 0, mesh: null }; grow(p, 64); POOLS.set(key, p); }
  return p;
}
// draw every part whose geometry has this name with another geometry and material, those already on the field included
export function reskin(name, geo, mat, farGeo = null) {
  SKINS.set(name, { geo, mat, farGeo });
  for (const p of POOLS.values()) if (p.base.name === name) { p.geo = geo; p.mat = mat; p.farGeo = farGeo; grow(p, p.mesh.instanceMatrix.count); }
}
// `far`: a lighter copy of the part, drawn for instances a long way from the camera (ADR 0058)
function grow(p, cap) {
  if (p.farGeo) { if (!p.far) p.far = { mat: p.mat, shadow: p.shadow, recv: p.recv, n: 0, mesh: null }; p.far.geo = p.farGeo; growMesh(p.far, cap); }
  growMesh(p, cap);
}
function growMesh(p, cap) {
  const old = p.mesh;
  const m = new THREE.InstancedMesh(p.geo, p.mat, cap);
  if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); scene.remove(old); old.dispose(); }   // keep what this frame already wrote
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = p.shadow; m.receiveShadow = p.recv; m.frustumCulled = false; m.count = 0;
  scene.add(m); p.mesh = m;
}
// a part drawn through the pool for its geometry: an Object3D carrying the transform
export function part(geo, mat, shadow = true, recv = shadow) {
  const o = new THREE.Object3D(); o.userData.pool = pool(geo, mat, shadow, recv); return o;
}
// register a unit's root so flush() draws its parts
export function track(root) { root.userData.parts = []; root.traverse(o => { if (o.userData.pool) root.userData.parts.push(o); }); MODELS.add(root); }

// a wreck: its parts become ordinary meshes with their own (darkened) material, and leave the pools
export function detach(root, recolor) {
  for (const o of root.userData.parts || []) {
    const p = o.userData.pool; if (!p) continue;
    const m = new THREE.Mesh(p.geo, recolor(p.mat)); m.castShadow = p.shadow; o.add(m); o.userData.pool = null;
  }
  root.userData.parts = [];
}

// visible all the way up? (a unit hides itself with g.visible; a part like the engineer's pack may hide on its own)
function shown(o, root) { for (let x = o; x; x = x.parent) { if (!x.visible) return false; if (x === root) return true; } return true; }
const FAR = 40;   // metres at the normal field of view; zooming in brings the detail back
export function flush() {
  for (const p of POOLS.values()) { p.n = 0; if (p.far) p.far.n = 0; }
  const zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(55 * Math.PI / 360), far2 = (FAR / zoom) ** 2, eye = camera.position;
  for (const root of MODELS) {
    if (!root.parent) { MODELS.delete(root); continue; }   // the unit's gone
    if (!root.visible || !root.userData.parts.length) continue;
    root.updateMatrixWorld(true);
    for (const o of root.userData.parts) {
      const p = o.userData.pool; if (!p || !shown(o, root)) continue;
      let q = p;
      if (p.far) { const e = o.matrixWorld.elements, dx = e[12] - eye.x, dy = e[13] - eye.y, dz = e[14] - eye.z; if (dx * dx + dy * dy + dz * dz > far2) q = p.far; }
      if (q.n >= q.mesh.instanceMatrix.count) grow(p, q.mesh.instanceMatrix.count * 2);
      q.mesh.setMatrixAt(q.n++, o.matrixWorld);
    }
  }
  for (const p of POOLS.values()) for (const q of p.far ? [p, p.far] : [p]) { q.mesh.count = q.n; q.mesh.visible = q.n > 0; q.mesh.instanceMatrix.needsUpdate = true; }
}
export const skinned = name => [...POOLS.values()].some(p => p.base.name === name && p.geo !== p.base);   // for tests
export const poolCount = () => POOLS.size;
// for tests: how many instances each pool drew last frame, keyed by its geometry's name if it has one
export function stats() { let drawn = 0; for (const p of POOLS.values()) drawn += p.n + (p.far ? p.far.n : 0); return { pools: POOLS.size, drawn, tracked: MODELS.size }; }
export function drawnOf(geo) { const p = [...POOLS.values()].find(q => q.base === geo); return p ? p.n + (p.far ? p.far.n : 0) : 0; }
