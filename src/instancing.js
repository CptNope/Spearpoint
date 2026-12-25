// Instanced unit rendering (ADR 0034). Soldiers and vehicles keep their Object3D hierarchy (hips, legs, rig, turret,
// barrel, wheels), so animation code is unchanged, but their parts are invisible placeholders. Each frame, flush()
// copies every visible placeholder's world matrix into one InstancedMesh per (geometry, shadow) pair, so a whole army
// is a few dozen draw calls instead of seven or eight per soldier.
import { THREE, scene } from './engine.js';

const POOLS = new Map();   // key → { mesh, n, geo, mat, shadow, recv, base }; base: the geometry the pool was made for
const MODELS = new Set();   // unit roots whose placeholders get drawn
const SKINS = new Map();   // geometry name → { geo, mat }: a detailed model that replaces that part (ADR 0057)
function pool(geo, mat, shadow, recv) {
  const key = geo.uuid + (shadow ? '+s' : '') + (recv ? '+r' : '');
  let p = POOLS.get(key);
  if (!p) { p = { geo, mat, ...SKINS.get(geo.name), base: geo, shadow, recv, n: 0, mesh: null }; grow(p, 64); POOLS.set(key, p); }
  return p;
}
// draw every part whose geometry has this name with another geometry and material, those already on the field included
export function reskin(name, geo, mat) {
  SKINS.set(name, { geo, mat });
  for (const p of POOLS.values()) if (p.base.name === name) { p.geo = geo; p.mat = mat; grow(p, p.mesh.instanceMatrix.count); }
}
function grow(p, cap) {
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
export function flush() {
  for (const p of POOLS.values()) p.n = 0;
  for (const root of MODELS) {
    if (!root.parent) { MODELS.delete(root); continue; }   // the unit's gone
    if (!root.visible || !root.userData.parts.length) continue;
    root.updateMatrixWorld(true);
    for (const o of root.userData.parts) {
      const p = o.userData.pool; if (!p || !shown(o, root)) continue;
      if (p.n >= p.mesh.instanceMatrix.count) grow(p, p.mesh.instanceMatrix.count * 2);
      p.mesh.setMatrixAt(p.n++, o.matrixWorld);
    }
  }
  for (const p of POOLS.values()) { p.mesh.count = p.n; p.mesh.instanceMatrix.needsUpdate = true; }
}
export const skinned = name => [...POOLS.values()].some(p => p.base.name === name && p.geo !== p.base);   // for tests
export const poolCount = () => POOLS.size;
// for tests: how many instances each pool drew last frame, keyed by its geometry's name if it has one
export function stats() { let drawn = 0; for (const p of POOLS.values()) drawn += p.n; return { pools: POOLS.size, drawn, tracked: MODELS.size }; }
export function drawnOf(geo) { const p = [...POOLS.values()].find(q => q.base === geo); return p ? p.n : 0; }
