// Reading the detailed models (ADR 0057), without knowing what they're for: the game (art.js) and the map editor
// (editor/view.js) both load through here.
import { THREE } from './engine.js';
import { TEAM } from './config.js';

// scenery (ADR 0060): which models stand in for each kind of thing on the map, mixed by position
export const SCENERY = { tree: ['pine', 'pine2', 'oak'], rock: ['rock', 'rock2', 'rock3'], ore: ['ore'], bag: ['bag'] };
const model = name => readGLB(new URL(`../assets/models/${name}.glb`, import.meta.url));
// every variety of one kind of scenery: [{ near, far, mat }]
export const sceneryLooks = kind => Promise.all(SCENERY[kind].map(async name => {
  const { parts, map } = await model(name), mat = new THREE.MeshStandardMaterial({ map, roughness: kind === 'ore' ? 0.35 : 0.95, metalness: 0 });
  if (kind === 'ore') { mat.emissiveMap = map; mat.emissive.setHex(0xffd890); mat.emissiveIntensity = 0.3; }   // a little glow of its own, so fields read at dusk
  return { near: parts[name], far: parts[name + '_far'], mat };
}));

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
export const teamMat = (map, paint, team) => {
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
