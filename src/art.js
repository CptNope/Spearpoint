// Detailed models (ADR 0057). Units and structures are built in code (models.js), and the game is playable with those
// alone. The models listed here load in the background and replace the matching parts by name, in the pools that draw
// them, so everything already on the field changes with them. A model that fails to load leaves the built one in place.
// Vehicles and structures come from TRELLIS.2 and are shrunk by tools/models/shrink.py. Soldiers and their weapons are
// free CC0 models by Quaternius, put together by tools/models/soldiers.py (ADR 0058, assets/models/CREDITS.md).
import { THREE } from './engine.js';
import { TEAM, query } from './config.js';
import { reskin } from './instancing.js';
import { VCM } from './models.js';
import { dress } from './scenery.js';
import { fogMaterial } from './fog.js';

export const SIGHTS = {};   // role → height of the detailed weapon's sights above the shoulder line, for aiming (player.js)

const MODELS = ['tank', 'hq', 'power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'ctower', 'harvester', 'scout', 'apc', 'arty', 'wall', 'gate', 'door'];
// scenery (ADR 0060): which models stand in for each kind of thing on the map, mixed by position
const SCENERY = { tree: ['pine', 'pine2', 'oak'], rock: ['rock', 'rock2', 'rock3'], ore: ['ore'], bag: ['bag'] };

// Reads the GLBs our tools write: one mesh per part, plain accessors, at most one embedded WebP. Not a general glTF loader
export async function readGLB(url) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer(), head = new DataView(buf); if (head.getUint32(0, true) !== 0x46546C67) throw new Error(`${url}: not a GLB`);
  const n = head.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 28 + n;
  const attr = (i, size) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5120: Int8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
    const stride = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : size, data = new T(buf, bin + v.byteOffset, a.count * stride);
    return stride === size ? new THREE.BufferAttribute(data, size, !!a.normalized) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data, stride), size, 0, !!a.normalized);
  };
  const parts = {};
  for (const m of j.meshes) {
    const p = m.primitives[0], g = new THREE.BufferGeometry();
    for (const [name, key, size] of [['position', 'POSITION', 3], ['normal', 'NORMAL', 3], ['uv', 'TEXCOORD_0', 2], ['color', 'COLOR_0', 4]]) if (p.attributes[key] !== undefined) g.setAttribute(name, attr(p.attributes[key], size));
    g.setIndex(attr(p.indices, 1)); g.computeBoundingSphere(); parts[m.name] = g;
  }
  if (!j.images) return { parts, extras: j.extras };
  const v = j.bufferViews[j.images[0].bufferView], img = await createImageBitmap(new Blob([new Uint8Array(buf, bin + v.byteOffset, v.byteLength)], { type: 'image/webp' }));
  const map = new THREE.Texture(img); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
  return { parts, map, paint: j.materials[0].extras.teamPaint };   // how bright the plain team paint is in this texture
}

// The models are painted with saturated blue where the team colour goes. The shader finds that blue and swaps in the
// team's colour, keeping the paint's light and dark, so three teams share one texture
const teamMat = (map, paint, team) => {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 }), tint = { value: new THREE.Color(TEAM[team].body).multiplyScalar(1 / paint) };
  m.onBeforeCompile = sh => {
    sh.uniforms.teamTint = tint;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 teamTint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float paint = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float isTeam = smoothstep(0.35, 0.7, (diffuseColor.b - diffuseColor.r) / max(paint, 0.001));
        diffuseColor.rgb = mix(diffuseColor.rgb, min(teamTint * paint, vec3(1.0)), isTeam);`);
  };
  m.customProgramCacheKey = () => 'team-paint';
  return m;
};

async function load(name) {
  const { parts, map, paint } = await readGLB(new URL(`../assets/models/${name}.glb`, import.meta.url));
  TEAM.forEach((_, t) => { const mat = teamMat(map, paint, t); for (const [part, geo] of Object.entries(parts)) if (!part.endsWith('_far')) reskin(`${part}_${t}`, geo, mat, parts[part + '_far']); });
}
async function loadScenery(kind) {
  dress(kind, await Promise.all(SCENERY[kind].map(async name => {
    const { parts, map } = await readGLB(new URL(`../assets/models/${name}.glb`, import.meta.url)), mat = new THREE.MeshStandardMaterial({ map, roughness: kind === 'ore' ? 0.35 : 0.95, metalness: 0 });
    if (kind === 'ore') { mat.emissiveMap = map; mat.emissive.setHex(0xffd890); mat.emissiveIntensity = 0.3; }   // a little glow of its own, so fields read at dusk
    fogMaterial(mat); return { near: parts[name], far: parts[name + '_far'], mat };
  })));
}
// soldiers have no texture: a colour per corner, where alpha marks the team's colours (0 main, 1/3 dark)
const teamPaint = (geo, team) => {
  const g = new THREE.BufferGeometry(), c = geo.attributes.color, out = new Float32Array(c.count * 3), main = new THREE.Color(TEAM[team].body), dark = new THREE.Color(TEAM[team].dark);
  for (let i = 0; i < c.count; i++) { const a = c.getW(i), t = a < 0.2 ? main : a < 0.6 ? dark : null; out.set(t ? [t.r, t.g, t.b] : [c.getX(i), c.getY(i), c.getZ(i)], i * 3); }
  g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index); g.setAttribute('color', new THREE.BufferAttribute(out, 3)); g.boundingSphere = geo.boundingSphere; return g;
};
async function loadSoldiers() {
  const { parts, extras } = await readGLB(new URL('../assets/models/soldiers.glb', import.meta.url));
  TEAM.forEach((_, t) => { for (const name of Object.keys(parts)) if (!name.endsWith('_far')) { const near = teamPaint(parts[name], t); near.name = `${name}_${t}_art`; reskin(`${name}_${t}`, near, VCM, teamPaint(parts[name + '_far'], t)); } });
  Object.assign(SIGHTS, extras.sights);
}
export const ready = query('art') === '0' ? Promise.resolve([]) : Promise.allSettled([...MODELS.map(load), loadSoldiers(), ...Object.keys(SCENERY).map(loadScenery)]).then(r => { r.forEach((x, i) => { if (x.status === 'rejected') console.warn(`Model "${[...MODELS, 'soldiers', ...Object.keys(SCENERY)][i]}" not loaded, using the built-in one:`, x.reason); }); return r; });
